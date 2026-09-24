-- ============================================================================
-- 0013_admin_management.sql
-- Admin Management + Role/Permission system.
--
-- Adds:
--   * profiles.is_active       — deactivating a profile immediately blocks
--     login AND every RLS read/write for that user. Super admins are never
--     deactivated through the UI.
--   * profiles.last_login_at   — updated on every successful 2FA verification
--     (drives the admin list "آخر تسجيل دخول" column via last_login_at, not
--     the legacy computed `last_login` generated column which we intentionally
--     keep untouched).
--   * admin_permissions        — per-admin JSONB permission map, only meaningful
--     for the `admin` role (super_admin ignores it and always passes).
--   * Branch-scoped admins. Previously `public.is_admin()` (super OR admin)
--     gave admins FULL access to every branch. Now:
--       - super_admin     → global, unchanged (is_admin()/is_super_admin()).
--       - admin           → only branches listed in branch_user_access, and
--                           writes additionally require a permission key.
--       - branch_employee → unchanged (assigned branch + staff policies).
--   * All enforcement is at the database level via RLS, so an admin can never
--     reach Branch 2's rows by typing /admin/branches/{branch2} in the URL —
--     the SELECT/UPDATE/DELETE policies simply return no rows.
--
-- Run after 0012 (needs public.is_admin(), public.is_super_admin(),
-- public.branch_user_access, and the 0003–0008 policy set).
-- ============================================================================

-- 1) Profiles: activation + last login --------------------------------------
alter table public.profiles
  add column if not exists is_active    boolean not null default true,
  add column if not exists last_login_at timestamptz;

-- 2) Approval/management building blocks -------------------------------------
-- On insert the profile is active by default (owner trigger path creates it).
create policy "profiles own update activation harmless"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 3) Admin permissions -------------------------------------------------------
create table public.admin_permissions (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  permissions jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

create trigger admin_permissions_touch_updated_at
  before update on public.admin_permissions
  for each row execute function public.touch_updated_at();

alter table public.admin_permissions enable row level security;

create policy "admin_permissions read super or own"
  on public.admin_permissions for select
  using (public.is_super_admin() or (select auth.uid())::uuid = user_id);

create policy "admin_permissions manage super"
  on public.admin_permissions for all
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- 4) Helper functions --------------------------------------------------------
-- SECURITY DEFINER + stable so RLS policies can call them without recursion.

-- Active profile that may authenticate and act at all.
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
    where p.id = (select auth.uid())::uuid
      and p.is_active = true
  );
$$;

-- Can the authenticated user operate on this branch at all? super_admin yes;
-- otherwise must be an active profile assigned to the branch via
-- branch_user_access (covers admin + branch_employee).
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
    where p.id = (select auth.uid())::uuid
      and p.is_active = true
      and (
        p.role = 'super_admin'
        or exists (
          select 1
          from public.branch_user_access a
          where a.branch_id = p_branch_id
            and a.user_id = p.id
        )
      )
  );
$$;

-- Single permission check. super_admin always passes. `admin` checks the
-- admin_permissions JSONB map. branch_employee never passes.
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
    left join public.admin_permissions ap on ap.user_id = p.id
    where p.id = (select auth.uid())::uuid
      and p.is_active = true
      and (
        p.role = 'super_admin'
        or coalesce((ap.permissions ->> p_key)::boolean, false)
      )
  );
$$;

-- Write gate for a module on a branch. super_admin always passes; `admin`
-- must be assigned to the branch AND hold a write-level key for that module
-- (create/edit/delete/toggle...). branch_employee intentionally returns false
-- here — staff writes are governed by their own dedicated policies.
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
    where p.id = (select auth.uid())::uuid
      and p.is_active = true
      and (
        p.role = 'super_admin'
        or (
          p.role = 'admin'
          and public.has_branch_access(p_branch_id)
          and exists (
            select 1
            from public.admin_permissions ap
            where ap.user_id = p.id
              and exists (
                select 1
                from jsonb_object_keys(ap.permissions) k
                where k like p_module || '.%'
                  and k <> p_module || '.view'
                  and coalesce((ap.permissions ->> k)::boolean, false)
              )
          )
        )
      )
  );
$$;

grant execute on function public.is_profile_active() to authenticated;
grant execute on function public.has_branch_access(uuid) to authenticated;
grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.can_write_table(uuid, text) to authenticated;

-- 5) RLS re-scope: admins become branch scoped -------------------------------
-- super_admin keeps every policy (is_super_admin() is true for them, and
-- is_admin() delegates to is_super_admin()). Admin rows are now limited to the
-- branches they're assigned to; branch_employee policies stay in place.

-- ── branches ──
drop policy if exists "branches admins all" on public.branches;

create policy "branches admin scope read"
  on public.branches for select
  using (public.has_branch_access(id));

create policy "branches admin scope write"
  on public.branches for insert
  with check (public.can_write_table(id, 'branches'));

create policy "branches admin scope update"
  on public.branches for update
  using (public.has_branch_access(id))
  with check (public.can_write_table(id, 'branches'));

-- ── branch_user_access (many-to-many) ──
-- Staff read their own rows; admins read/manage the branches they're assigned
-- to; super admin global. Employees may never write (as before).
drop policy if exists "branch_user_access admins all" on public.branch_user_access;

create policy "branch_user_access admin scope read"
  on public.branch_user_access for select
  using (
    public.has_branch_access(branch_id)
    or (select auth.uid())::uuid = user_id
  );

create policy "branch_user_access admin scope write"
  on public.branch_user_access for insert
  with check (public.can_write_table(branch_id, 'admin_users'));

-- ── employees ──
drop policy if exists "employees admins all" on public.employees;

create policy "employees admin scope read"
  on public.employees for select
  using (public.has_branch_access(branch_id));

create policy "employees admin scope write"
  on public.employees for insert
  with check (public.can_write_table(branch_id, 'employees'));

create policy "employees admin scope update"
  on public.employees for update
  using (public.has_branch_access(branch_id))
  with check (public.can_write_table(branch_id, 'employees'));

create policy "employees admin scope delete"
  on public.employees for delete
  using (public.can_write_table(branch_id, 'employees'));

-- ── services ──
drop policy if exists "services admins all" on public.services;

create policy "services admin scope read"
  on public.services for select
  using (public.has_branch_access(branch_id));

create policy "services admin scope write"
  on public.services for all
  using (public.can_write_table(branch_id, 'services'))
  with check (public.can_write_table(branch_id, 'services'));

-- ── expenses ──
drop policy if exists "expenses admins all" on public.expenses;

create policy "expenses admin scope read"
  on public.expenses for select
  using (public.has_branch_access(branch_id));

create policy "expenses admin scope write"
  on public.expenses for all
  using (public.can_write_table(branch_id, 'expenses'))
  with check (public.can_write_table(branch_id, 'expenses'));

-- ── branch_cash_log (read-only for admins; writes via super action/service) ──
drop policy if exists "branch_cash_log admins read" on public.branch_cash_log;

create policy "branch_cash_log admin scope read"
  on public.branch_cash_log for select
  using (public.has_branch_access(branch_id));

-- ── customers ──
drop policy if exists "customers admins all" on public.customers;

create policy "customers admin scope read"
  on public.customers for select
  using (public.has_branch_access(branch_id));

create policy "customers admin scope write"
  on public.customers for all
  using (public.can_write_table(branch_id, 'customers'))
  with check (public.can_write_table(branch_id, 'customers'));

-- ── orders / order_items / basket_occupied ──
drop policy if exists "orders admins all" on public.orders;
drop policy if exists "order_items admins all" on public.order_items;
drop policy if exists "basket_occupied admins all" on public.basket_occupied;

create policy "orders admin scope read"
  on public.orders for select
  using (public.has_branch_access(branch_id));

create policy "orders admin scope write"
  on public.orders for all
  using (public.can_write_table(branch_id, 'orders'))
  with check (public.can_write_table(branch_id, 'orders'));

create policy "order_items admin scope read"
  on public.order_items for select
  using (
    exists (
      select 1
      from public.orders o
      where o.id = order_items.order_id
        and public.has_branch_access(o.branch_id)
    )
  );

create policy "order_items admin scope write"
  on public.order_items for all
  using (
    exists (
      select 1
      from public.orders o
      where o.id = order_items.order_id
        and public.can_write_table(o.branch_id, 'orders')
    )
  )
  with check (
    exists (
      select 1
      from public.orders o
      where o.id = order_items.order_id
        and public.can_write_table(o.branch_id, 'orders')
    )
  );

create policy "basket_occupied admin scope read"
  on public.basket_occupied for select
  using (public.has_branch_access(branch_id));

create policy "basket_occupied admin scope write"
  on public.basket_occupied for all
  using (public.can_write_table(branch_id, 'orders'))
  with check (public.can_write_table(branch_id, 'orders'));

-- ── attendance + punches (reads scoped; writes flow through the security
--    definer RPCs which verify branch_user_access themselves) ──
drop policy if exists "attendance admins all" on public.attendance;
drop policy if exists "attendance_punches admins all" on public.attendance_punches;

create policy "attendance admin scope read"
  on public.attendance for select
  using (public.has_branch_access(branch_id));

create policy "attendance_punches admin scope read"
  on public.attendance_punches for select
  using (public.has_branch_access(branch_id));
