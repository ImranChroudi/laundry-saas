-- ============================================================================
-- 0031_clerk_auth.sql
-- Clerk becomes the identity provider.
--
-- Supabase still enforces RLS. Requests carry the Clerk session token, which
-- Supabase verifies through its native Clerk third-party-auth integration (or,
-- on the deprecated setup, a Clerk JWT template signed with the Supabase JWT
-- secret). Either way the "sub" claim is the Clerk user id. Because that id is
-- not a UUID, auth.uid() cannot be used; every helper/policy that used it now
-- resolves the profile through:
--
--     profiles.clerk_id = auth.jwt() ->> 'sub'
--
-- This file:
--   1. adds public.current_profile_id()
--   2. recreates the 14 functions that referenced auth.uid()
--   3. recreates the 23 policies that referenced auth.uid()
--
-- A UUID "sub" (legacy Supabase Auth users) still resolves via profiles.id, so
-- the app keeps working while users are re-linked to Clerk.
--
-- Apply AFTER 0030. Safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Map the Clerk subject to a profile id
-- ---------------------------------------------------------------------------
create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id
  from public.profiles p
  where p.clerk_id = nullif(auth.jwt() ->> 'sub', '')
     or p.id = case
                 when (auth.jwt() ->> 'sub')
                      ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
                 then (auth.jwt() ->> 'sub')::uuid
               end
  limit 1;
$$;

comment on function public.current_profile_id() is
  'Resolves the authenticated Clerk user (auth.jwt()->>''sub'') to public.profiles.id. Replaces auth.uid() after the Clerk migration.';

grant execute on function public.current_profile_id() to anon, authenticated, service_role;

-- public.is_super_admin
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = public.current_profile_id()
      and p.role = 'super_admin'
  );
$$;

-- public.prevent_role_change
create or replace function public.prevent_role_change()
returns trigger
language plpgsql
as $$
begin
  if new.role is distinct from old.role
     and public.current_profile_id() is not null
     and not public.is_super_admin() then
    raise exception 'only a super admin can change roles';
  end if;
  return new;
end;
$$;

-- public.verify_login_code
create or replace function public.verify_login_code(p_user_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v          jsonb;
  v_attempts int;
begin
  if p_user_id is distinct from public.current_profile_id() then
    raise exception 'forbidden';
  end if;

  -- sweep expired rows for this user
  delete from public.login_codes
   where user_id = p_user_id
     and verified_at is null
     and expires_at <= now();

  select case
    when c.id is null
      then jsonb_build_object('ok', false, 'reason', 'not_found')
    when c.attempts >= 5
      then jsonb_build_object('ok', false, 'reason', 'locked')
    when now() > c.expires_at
      then jsonb_build_object('ok', false, 'reason', 'expired')
    when encode(extensions.digest(c.code_salt || p_code, 'sha256'), 'hex') <> c.code_hash
      then jsonb_build_object('ok', false, 'reason', 'invalid')
    else jsonb_build_object('ok', true)
  end into v
  from (
    select *
    from public.login_codes
    where user_id = p_user_id
      and verified_at is null
    order by created_at desc
    limit 1
  ) c;

  if (v ->> 'ok') = 'false' and (v ->> 'reason') = 'invalid' then
    update public.login_codes
       set attempts = attempts + 1
     where user_id = p_user_id
       and verified_at is null
     returning attempts into v_attempts;

    v := v || jsonb_build_object('attempts_left', greatest(0, 5 - v_attempts));

    if v_attempts >= 5 then
      delete from public.login_codes
       where user_id = p_user_id
         and verified_at is null;
    end if;
  elsif (v ->> 'ok') = 'true' then
    -- single-use: invalidate this and any sibling rows at once
    delete from public.login_codes where user_id = p_user_id;
  end if;

  return v;
end;
$$;

-- public.is_admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = public.current_profile_id()
      and p.role in ('super_admin', 'admin', 'accountant')
  );
$$;

-- public.branch_check_in
create or replace function public.branch_check_in(
    p_branch_id  uuid,
    p_employee_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_caller uuid := (select public.current_profile_id());
    v_id     uuid;
    v_login_ts timestamptz := now();
    v_local_date date;
begin
    if not exists (
        select 1
        from public.branch_user_access a
        where a.branch_id = p_branch_id and a.user_id = v_caller
    ) then
        return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
    end if;

    if not exists (
        select 1
        from public.employees e
        where e.id = p_employee_id
          and e.branch_id = p_branch_id
          and e.is_active = true
    ) then
        return jsonb_build_object('ok', false, 'code', 'EMPLOYEE_NOT_FOUND');
    end if;

    v_local_date := public.branch_local_date(p_branch_id, v_login_ts);

    insert into public.attendance (date, branch_id, employee_id, first_login)
    values (v_local_date, p_branch_id, p_employee_id, v_login_ts)
    on conflict (branch_id, employee_id, date) do nothing
    returning id into v_id;

    if v_id is not null then
        insert into public.attendance_punches (branch_id, employee_id, punch_type, punched_at)
        values (p_branch_id, p_employee_id, 'in', v_login_ts);
        return jsonb_build_object('ok', true, 'code', 'CHECKED_IN');
    end if;

    -- Re-entry after a same-day checkout: re-open the row so the employee is
    -- present again (their punch history still records every in/out).
    update public.attendance
       set last_logout = null
     where branch_id = p_branch_id
       and employee_id = p_employee_id
       and date = v_local_date
       and last_logout is not null
     returning id into v_id;

    if v_id is not null then
        insert into public.attendance_punches (branch_id, employee_id, punch_type, punched_at)
        values (p_branch_id, p_employee_id, 'in', v_login_ts);
        return jsonb_build_object('ok', true, 'code', 'CHECKED_IN');
    end if;

    -- Already inside (any device / duplicate submit)
    if exists (
        select 1
        from public.attendance a
        where a.branch_id = p_branch_id
          and a.employee_id = p_employee_id
          and a.date = v_local_date
          and a.last_logout is null
    ) then
        return jsonb_build_object('ok', true, 'code', 'ALREADY_PRESENT');
    end if;

    return jsonb_build_object('ok', true, 'code', 'ALREADY_CHECKED_OUT');
end $$;

-- public.branch_check_out
create or replace function public.branch_check_out(
    p_branch_id  uuid,
    p_employee_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_caller uuid := (select public.current_profile_id());
    v_rows   int := 0;
    v_logout_ts timestamptz := now();
begin
    if not exists (
        select 1
        from public.branch_user_access a
        where a.branch_id = p_branch_id and a.user_id = v_caller
    ) then
        return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
    end if;

    if not exists (
        select 1
        from public.employees e
        where e.id = p_employee_id and e.branch_id = p_branch_id
    ) then
        return jsonb_build_object('ok', false, 'code', 'EMPLOYEE_NOT_FOUND');
    end if;

    update public.attendance
       set last_logout = v_logout_ts
     where id = (
        select id
        from public.attendance
        where branch_id = p_branch_id
          and employee_id = p_employee_id
          and last_logout is null
        order by first_login desc
        limit 1
     );

    get diagnostics v_rows = row_count;

    if v_rows = 0 then
        return jsonb_build_object('ok', false, 'code', 'NOT_PRESENT');
    end if;

    insert into public.attendance_punches (branch_id, employee_id, punch_type, punched_at)
    values (p_branch_id, p_employee_id, 'out', v_logout_ts);

    return jsonb_build_object('ok', true, 'code', 'CHECKED_OUT');
end $$;

-- public.next_branch_order_number
create or replace function public.next_branch_order_number(p_branch_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_base bigint;
  v_next bigint;
begin
  -- Branch isolation: only staff of this branch, or admins.
  if not (
    public.is_admin()
    or exists (
      select 1 from public.branch_user_access a
      where a.branch_id = p_branch_id
        and a.user_id = public.current_profile_id()
    )
  ) then
    raise exception 'forbidden';
  end if;

  -- Base used when the counter row does not exist yet (new branch).
  -- Never less than 4999, so order numbers always start from 5000.
  select greatest(coalesce(max(order_number), 0), 4999) into v_base
  from public.orders
  where branch_id = p_branch_id;

  insert into public.branch_order_counters (branch_id, current_order_number)
  values (p_branch_id, v_base + 1)
  on conflict (branch_id)
  do update set current_order_number = public.branch_order_counters.current_order_number + 1
  returning current_order_number into v_next;

  return v_next;
end;
$$;

-- public.increase_order_counter
create or replace function public.increase_order_counter(
  p_branch_id uuid,
  p_new_value bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old bigint;
  v_found boolean := false;
begin
  if not public.is_super_admin() then
    raise exception 'forbidden';
  end if;

  select current_order_number into v_old
  from public.branch_order_counters
  where branch_id = p_branch_id
  for update;

  if found then
    v_found := true;
  else
    -- No counter row yet: seed from existing orders (never below 4999, so the
    -- counter always starts from 5000) before validating.
    select greatest(coalesce(max(order_number), 0), 4999) into v_old
    from public.orders
    where branch_id = p_branch_id;
  end if;

  -- Strict business rule: never lower the counter.
  if p_new_value < v_old then
    return jsonb_build_object('ok', false, 'reason', 'cannot_decrease');
  end if;

  -- Equal value is allowed as a no-op.
  if p_new_value = v_old then
    return jsonb_build_object(
      'ok', true, 'changed', false,
      'previous', v_old, 'current', v_old, 'next', v_old + 1
    );
  end if;

  if v_found then
    update public.branch_order_counters
    set current_order_number = p_new_value
    where branch_id = p_branch_id;
  else
    insert into public.branch_order_counters (branch_id, current_order_number)
    values (p_branch_id, p_new_value);
  end if;

  insert into public.branch_order_counter_audit (
    branch_id, previous_value, new_value, changed_by
  ) values (
    p_branch_id, v_old, p_new_value, (select public.current_profile_id())
  );

  return jsonb_build_object(
    'ok', true, 'changed', true,
    'previous', v_old, 'current', p_new_value, 'next', p_new_value + 1
  );
end;
$$;

-- public.is_profile_active
create or replace function public.is_profile_active()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = public.current_profile_id()
      and p.is_active = true
  );
$$;

-- public.has_branch_access
create or replace function public.has_branch_access(p_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = public.current_profile_id()
      and p.is_active = true
      and (
        p.role = 'super_admin'
        or (
          p.role <> 'accountant'
          and exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = p_branch_id
              and a.user_id = p.id
          )
        )
      )
  );
$$;

-- public.has_permission
create or replace function public.has_permission(p_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = public.current_profile_id()
      and p.is_active = true
      and p.role in ('super_admin', 'admin')
  );
$$;

-- public.can_write_table
create or replace function public.can_write_table(p_branch_id uuid, p_module text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = public.current_profile_id()
      and p.is_active = true
      and (
        p.role = 'super_admin'
        or (
          p.role = 'admin'
          and public.has_branch_access(p_branch_id)
        )
      )
  );
$$;

-- public.is_accountant
create or replace function public.is_accountant()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = public.current_profile_id()
      and p.role = 'accountant'
      and p.is_active = true
  );
$$;

-- public.has_financial_access
create or replace function public.has_financial_access(p_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = public.current_profile_id()
      and p.is_active = true
      and (
        p.role = 'super_admin'
        or (
          p.role in ('admin', 'accountant')
          and exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = p_branch_id
              and a.user_id = p.id
          )
        )
      )
  );
$$;

-- policy public.profiles :: profiles read own
DROP POLICY IF EXISTS "profiles read own" ON public.profiles;
create policy "profiles read own"
  on public.profiles for select
  using (public.current_profile_id() = id);

-- policy public.profiles :: profiles update own
DROP POLICY IF EXISTS "profiles update own" ON public.profiles;
create policy "profiles update own"
  on public.profiles for update
  using (public.current_profile_id() = id)
  with check (public.current_profile_id() = id);

-- policy public.login_codes :: login_codes read own
DROP POLICY IF EXISTS "login_codes read own" ON public.login_codes;
create policy "login_codes read own"
  on public.login_codes for select
  using (public.current_profile_id() = user_id);

-- policy public.branches :: branches employees read assigned
DROP POLICY IF EXISTS "branches employees read assigned" ON public.branches;
create policy "branches employees read assigned"
  on public.branches for select
  using (
    (is_deleted = false)
    and exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.branch_user_access :: branch_user_access owners select
DROP POLICY IF EXISTS "branch_user_access owners select" ON public.branch_user_access;
create policy "branch_user_access owners select"
  on public.branch_user_access for select
  using (public.current_profile_id() = user_id);

-- policy public.employees :: employees branch staff read
DROP POLICY IF EXISTS "employees branch staff read" ON public.employees;
create policy "employees branch staff read"
  on public.employees for select
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = employees.branch_id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.expenses :: expenses branch staff read
DROP POLICY IF EXISTS "expenses branch staff read" ON public.expenses;
create policy "expenses branch staff read"
  on public.expenses for select
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = expenses.branch_id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.services :: services branch staff read live
DROP POLICY IF EXISTS "services branch staff read live" ON public.services;
create policy "services branch staff read live"
  on public.services for select
  using (
    (is_deleted = false)
    and exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = services.branch_id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.attendance :: attendance branch staff read own branch
DROP POLICY IF EXISTS "attendance branch staff read own branch" ON public.attendance;
create policy "attendance branch staff read own branch"
  on public.attendance for select
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = attendance.branch_id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.attendance_punches :: attendance_punches branch staff read own branch
DROP POLICY IF EXISTS "attendance_punches branch staff read own branch" ON public.attendance_punches;
create policy "attendance_punches branch staff read own branch"
  on public.attendance_punches for select
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = attendance_punches.branch_id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.customers :: customers branch staff all
DROP POLICY IF EXISTS "customers branch staff all" ON public.customers;
create policy "customers branch staff all"
  on public.customers for all
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = customers.branch_id
        and a.user_id = public.current_profile_id()
    )
  )
  with check (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = customers.branch_id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.orders :: orders branch staff all
DROP POLICY IF EXISTS "orders branch staff all" ON public.orders;
create policy "orders branch staff all"
    on public.orders for all
    using (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = orders.branch_id
              and a.user_id = public.current_profile_id()
        )
    )
    with check (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = orders.branch_id
              and a.user_id = public.current_profile_id()
        )
    );

-- policy public.order_items :: order_items branch staff all
DROP POLICY IF EXISTS "order_items branch staff all" ON public.order_items;
create policy "order_items branch staff all"
    on public.order_items for all
    using (
        exists (
            select 1
            from public.orders o
            join public.branch_user_access a on a.branch_id = o.branch_id
            where o.id = order_items.order_id
              and a.user_id = public.current_profile_id()
        )
    )
    with check (
        exists (
            select 1
            from public.orders o
            join public.branch_user_access a on a.branch_id = o.branch_id
            where o.id = order_items.order_id
              and a.user_id = public.current_profile_id()
        )
    );

-- policy public.basket_occupied :: basket_occupied branch staff all
DROP POLICY IF EXISTS "basket_occupied branch staff all" ON public.basket_occupied;
create policy "basket_occupied branch staff all"
    on public.basket_occupied for all
    using (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = basket_occupied.branch_id
              and a.user_id = public.current_profile_id()
        )
    )
    with check (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = basket_occupied.branch_id
              and a.user_id = public.current_profile_id()
        )
    );

-- policy public.profiles :: profiles own update activation harmless
DROP POLICY IF EXISTS "profiles own update activation harmless" ON public.profiles;
create policy "profiles own update activation harmless"
  on public.profiles for update
  using (public.current_profile_id() = id)
  with check (public.current_profile_id() = id);

-- policy public.branch_user_access :: branch_user_access admin scope read
DROP POLICY IF EXISTS "branch_user_access admin scope read" ON public.branch_user_access;
create policy "branch_user_access admin scope read"
  on public.branch_user_access for select
  using (
    public.has_branch_access(branch_id)
    or public.current_profile_id() = user_id
  );

-- policy public.services :: services branch staff update serial
DROP POLICY IF EXISTS "services branch staff update serial" ON public.services;
create policy "services branch staff update serial"
  on public.services for update
  using (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = services.branch_id
        and a.user_id = public.current_profile_id()
    )
  )
  with check (
    exists (
      select 1
      from public.branch_user_access a
      where a.branch_id = services.branch_id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.branch_cash_log :: branch_cash_log branch_employee insert
DROP POLICY IF EXISTS "branch_cash_log branch_employee insert" ON public.branch_cash_log;
create policy "branch_cash_log branch_employee insert"
    on public.branch_cash_log for insert
    with check (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = branch_cash_log.branch_id
              and a.user_id = public.current_profile_id()
        )
    );

-- policy public.products :: products branch staff read live
DROP POLICY IF EXISTS "products branch staff read live" ON public.products;
create policy "products branch staff read live"
  on public.products for select
  using (
    (is_deleted = false)
    and exists (
      select 1 from public.branch_user_access a
      where a.branch_id = products.branch_id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.product_sales :: product_sales branch staff read
DROP POLICY IF EXISTS "product_sales branch staff read" ON public.product_sales;
create policy "product_sales branch staff read"
  on public.product_sales for select
  using (
    exists (
      select 1 from public.branch_user_access a
      where a.branch_id = product_sales.branch_id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.product_sales :: product_sales branch staff insert
DROP POLICY IF EXISTS "product_sales branch staff insert" ON public.product_sales;
create policy "product_sales branch staff insert"
  on public.product_sales for insert
  with check (
    exists (
      select 1 from public.branch_user_access a
      where a.branch_id = product_sales.branch_id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.product_sale_items :: product_sale_items branch staff read
DROP POLICY IF EXISTS "product_sale_items branch staff read" ON public.product_sale_items;
create policy "product_sale_items branch staff read"
  on public.product_sale_items for select
  using (
    exists (
      select 1 from public.product_sales s
      join public.branch_user_access a on a.branch_id = s.branch_id
      where s.id = product_sale_items.sale_id
        and a.user_id = public.current_profile_id()
    )
  );

-- policy public.product_sale_items :: product_sale_items branch staff insert
DROP POLICY IF EXISTS "product_sale_items branch staff insert" ON public.product_sale_items;
create policy "product_sale_items branch staff insert"
  on public.product_sale_items for insert
  with check (
    exists (
      select 1 from public.product_sales s
      join public.branch_user_access a on a.branch_id = s.branch_id
      where s.id = product_sale_items.sale_id
        and a.user_id = public.current_profile_id()
    )
  );

-- ============================================================================
-- Verify after running:
--   select public.current_profile_id();  -- with a Clerk JWT present
--
-- Every profile that should be able to sign in needs profiles.clerk_id set.
-- The app auto-links an existing profile by email on the first Clerk sign-in;
-- new users created from /admin/users get clerk_id immediately.
-- ============================================================================
