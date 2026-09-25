-- ============================================================================
-- 0016_user_management.sql
-- User Management replaces the old Admin Management + fine-grained permission
-- model. Authorization becomes: super_admin (global) / admin (full operations
-- on ASSIGNED branches) / accountant (financial-only on assigned branches).
--
--   * Drops public.admin_permissions (the per-admin JSONB permission map) and
--     the two helpers that read it:
--       - has_permission(text)    → role-based (super_admin|admin, active).
--       - can_write_table(uuid,text) → super_admin OR (admin AND assigned).
--   * Adds get_finance_report() — an aggregates-only SECURITY DEFINER RPC that
--     re-checks has_financial_access()/branch assignment per call. It is the
--     ONLY finance read source for Accountants (no operational row access).
--
-- Runs after 0015 (needs is_accountant(), has_financial_access(),
-- branch_user_access, profiles.role/is_active and the 0013 RLS set).
-- ============================================================================

-- 1) Drop the obsolete permission layer ---------------------------------------
drop trigger if exists admin_permissions_touch_updated_at
  on public.admin_permissions;
drop policy if exists "admin_permissions read super or own"
  on public.admin_permissions;
drop policy if exists "admin_permissions manage super"
  on public.admin_permissions;
drop table if exists public.admin_permissions;

-- 2) Redefine has_permission() — role-based, no JSONB map ----------------------
-- super_admin and admin are authorized for every OPERATIONAL module by role;
-- accountant and branch_employee never pass (they get no operational RLS).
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
    where p.id = (select auth.uid())::uuid
      and p.is_active = true
      and p.role in ('super_admin', 'admin')
  );
$$;

-- 3) Redefine can_write_table() — admin writes anything on assigned branches --
-- super_admin global; admin must be an active profile assigned to the branch
-- (full operational access, no module-level keys). branch_employee returns
-- false here — staff writes flow through their own dedicated policies.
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
        )
      )
  );
$$;

grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.can_write_table(uuid, text) to authenticated;

-- 4) Close the accountant operational leak -----------------------------------
-- 0015 gave the accountant read access to branches (via has_financial_access)
-- but purposely NO policies on operational tables (orders/expenses/...). The
-- pre-existing 0013 "admin scope" policies, however, keyed off
-- has_branch_access(), which ALSO returned true for an assigned accountant —
-- allowing them to read order/expense/employee rows. Exclude the accountant
-- from has_branch_access: their ONLY row read becomes branches (0015 policy);
-- every financial fact flows through get_finance_report() / finance RPCs.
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

grant execute on function public.has_branch_access(uuid) to authenticated;

-- 4b) Membership writes are super-admin-only ----------------------------------
-- Under the redefined can_write_table() an admin assigned to a branch could
-- INSERT new branch_user_access rows for that branch (e.g. pulling other users
-- in). Membership grants are now strictly super-admin (the user-management
-- actions write through the service role, so this only affects dashboard-RLS
-- writes).
drop policy if exists "branch_user_access admin scope write"
  on public.branch_user_access;

create policy "branch_user_access super write"
  on public.branch_user_access for insert
  with check (public.is_super_admin());

-- 5) Financial report RPC (aggregates ONLY, SECURITY DEFINER) ------------------
-- Returned payload is pure numbers / financial facts:
--   totals   { revenue, unpaid, orders_count, paid_orders_count, expenses,
--              profit, cash_balance }
--   previous { revenue, unpaid, orders_count, paid_orders_count, expenses,
--              profit }              (same duration ending at p_from)
--   branches [{ branch_id, name, revenue, unpaid, orders_count, expenses,
--               cash_balance }]
--   series   [{ date, revenue, unpaid }]          bucketed by p_interval
--   expenses_series [{ date, expenses }]          bucketed by p_interval
--   recent   [{ order_number, branch_name, total_price, paid, status,
--               created_at }]        (last 10 financial entries)
--
-- Revenue is scoped to paid orders. This is used by admins AND accountants and
-- re-checks has_financial_access() per requested branch.
create or replace function public.get_finance_report(
  p_branch_id uuid default null,
  p_from      timestamptz default null,
  p_to        timestamptz default null,
  p_interval  text default 'day'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_scope        uuid[];
  v_from         timestamptz;
  v_to           timestamptz;
  v_has_range    boolean;
  v_prev_from    timestamptz;
  v_prev_to      timestamptz;
  v_rev          numeric := 0;
  v_unpaid       numeric := 0;
  v_orders       bigint  := 0;
  v_paid_orders  bigint  := 0;
  v_expenses     numeric := 0;
  v_cash         numeric := 0;
  v_prev_rev     numeric := 0;
  v_prev_unpaid  numeric := 0;
  v_prev_orders  bigint  := 0;
  v_prev_paid    bigint  := 0;
  v_prev_exp     numeric := 0;
  v_branches     jsonb;
  v_series       jsonb;
  v_exp_series   jsonb;
  v_recent       jsonb;
begin
  -- Scope = branches the caller may financially read (super_admin = all).
  select coalesce(array_agg(id), '{}'::uuid[])
  into v_scope
  from public.branches b
  where public.has_financial_access(b.id);

  if p_branch_id is not null then
    if not (p_branch_id = any (v_scope)) then
      return jsonb_build_object('ok', false, 'error', 'not_authorized');
    end if;
    v_scope := array[p_branch_id];
  end if;

  if cardinality(v_scope) = 0 then
    return jsonb_build_object(
      'ok', true,
      'totals', jsonb_build_object(
        'revenue', 0, 'unpaid', 0, 'orders_count', 0, 'paid_orders_count', 0,
        'expenses', 0, 'profit', 0, 'cash_balance', 0
      ),
      'previous', jsonb_build_object(
        'revenue', 0, 'unpaid', 0, 'orders_count', 0, 'paid_orders_count', 0,
        'expenses', 0, 'profit', 0
      ),
      'branches', '[]'::jsonb, 'series', '[]'::jsonb,
      'expenses_series', '[]'::jsonb, 'recent', '[]'::jsonb
    );
  end if;

  v_from      := coalesce(p_from, '-infinity'::timestamptz);
  v_to        := coalesce(p_to,   'infinity'::timestamptz);
  v_has_range := p_from is not null and p_to is not null;

  -- ── Current-period totals ──
  select
    coalesce(sum(o.total_price) filter (where o.paid), 0),
    coalesce(sum(o.total_price) filter (where not o.paid), 0),
    count(*) filter (where o.paid),
    count(*)
  into v_rev, v_unpaid, v_paid_orders, v_orders
  from public.orders o
  where o.branch_id = any (v_scope)
    and o.created_at >= v_from
    and o.created_at <  v_to;

  select coalesce(sum(e.amount), 0)
  into v_expenses
  from public.expenses e
  where e.branch_id = any (v_scope)
    and e.created_at >= v_from
    and e.created_at <  v_to;

  select coalesce(sum(b.cash_balance), 0)
  into v_cash
  from public.branches b
  where b.id = any (v_scope);

  -- ── Per-branch table ──
  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  into v_branches
  from (
    select
      b.id                    as branch_id,
      b.name                  as name,
      coalesce(sum(o.total_price) filter (where o.paid), 0) as revenue,
      coalesce(sum(o.total_price) filter (where not o.paid), 0) as unpaid,
      count(o.id) filter (where o.paid) as orders_count,
      coalesce(e.expenses, 0) as expenses,
      b.cash_balance          as cash_balance
    from public.branches b
    left join public.orders o
      on o.branch_id = b.id
     and o.created_at >= v_from
     and o.created_at <  v_to
    left join (
      select ee.branch_id, sum(ee.amount) as expenses
      from public.expenses ee
      where ee.created_at >= v_from
        and ee.created_at <  v_to
      group by ee.branch_id
    ) e on e.branch_id = b.id
    where b.id = any (v_scope)
    group by b.id, b.name, b.cash_balance, e.expenses
  ) t;

  -- ── Time series (orders) ──
  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  into v_series
  from (
    select
      to_char(date_trunc(p_interval, o.created_at), 'YYYY-MM-DD') as "date",
      coalesce(sum(o.total_price) filter (where o.paid), 0) as revenue,
      coalesce(sum(o.total_price) filter (where not o.paid), 0) as unpaid
    from public.orders o
    where o.branch_id = any (v_scope)
      and o.created_at >= v_from
      and o.created_at <  v_to
    group by to_char(date_trunc(p_interval, o.created_at), 'YYYY-MM-DD')
    order by 1
  ) t;

  -- ── Time series (expenses) ──
  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  into v_exp_series
  from (
    select
      to_char(date_trunc(p_interval, e.created_at), 'YYYY-MM-DD') as "date",
      coalesce(sum(e.amount), 0) as expenses
    from public.expenses e
    where e.branch_id = any (v_scope)
      and e.created_at >= v_from
      and e.created_at <  v_to
    group by to_char(date_trunc(p_interval, e.created_at), 'YYYY-MM-DD')
    order by 1
  ) t;

  -- ── Recent financial entries ──
  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  into v_recent
  from (
    select
      o.order_number,
      b.name as branch_name,
      o.total_price,
      o.paid,
      o.status,
      o.created_at
    from public.orders o
    join public.branches b on b.id = o.branch_id
    where o.branch_id = any (v_scope)
    order by o.created_at desc
    limit 10
  ) t;

  -- ── Previous period (same duration, ending at p_from) ──
  if v_has_range then
    v_prev_to   := v_from;
    v_prev_from := v_from - (v_to - v_from);

    select
      coalesce(sum(o.total_price) filter (where o.paid), 0),
      coalesce(sum(o.total_price) filter (where not o.paid), 0),
      count(*) filter (where o.paid),
      count(*)
    into v_prev_rev, v_prev_unpaid, v_prev_paid, v_prev_orders
    from public.orders o
    where o.branch_id = any (v_scope)
      and o.created_at >= v_prev_from
      and o.created_at <  v_prev_to;

    select coalesce(sum(e.amount), 0)
    into v_prev_exp
    from public.expenses e
    where e.branch_id = any (v_scope)
      and e.created_at >= v_prev_from
      and e.created_at <  v_prev_to;
  end if;

  return jsonb_build_object(
    'ok', true,
    'totals', jsonb_build_object(
      'revenue', v_rev,
      'unpaid', v_unpaid,
      'orders_count', v_orders,
      'paid_orders_count', v_paid_orders,
      'expenses', v_expenses,
      'profit', v_rev - v_expenses,
      'cash_balance', v_cash
    ),
    'previous', jsonb_build_object(
      'revenue', v_prev_rev,
      'unpaid', v_prev_unpaid,
      'orders_count', v_prev_orders,
      'paid_orders_count', v_prev_paid,
      'expenses', v_prev_exp,
      'profit', v_prev_rev - v_prev_exp
    ),
    'branches', v_branches,
    'series', v_series,
    'expenses_series', v_exp_series,
    'recent', v_recent
  );
end;
$$;

grant execute on function public.get_finance_report(uuid, timestamptz, timestamptz, text) to authenticated;