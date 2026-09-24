-- ============================================================================
-- 0015_accountant_role_functions.sql  (PART 2 of 2 — USES 'accountant')
-- ============================================================================
-- Runs AFTER 0014 committed the `accountant` enum value (fixes PostgreSQL
-- error 55P04 "new enum values must be committed before they can be used").
-- Everything below references role = 'accountant', so it MUST be a separate
-- migration from the ALTER TYPE ... ADD VALUE.
--
-- Depends on: 0013_admin_management.sql (is_admin(), is_super_admin(),
-- admin_permissions, branch_user_access, profiles.role/is_active, RLS set),
-- plus 0014_accountant_role.sql (enum value).
-- ============================================================================

-- 2) is_accountant() ------------------------------------------------------------
-- Mirrors is_admin()/is_super_admin(); used by RLS policy + RPC WITHOUT
-- recursion (checks profiles directly, NOT via is_admin()).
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
    where p.id = (select auth.uid())::uuid
      and p.role = 'accountant'
      and p.is_active = true
  );
$$;

-- 3) has_financial_access(p_branch_id) ------------------------------------------
-- TRUE for super_admin globally; for admin AND accountant ONLY when assigned
-- to that branch via branch_user_access. branch_employee NEVER passes. Used
-- by the Accountant's RLS policy AND re-checked inside the finance RPC.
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
    where p.id = (select auth.uid())::uuid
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

-- 4) Finance summary RPC (aggregates ONLY, SECURITY DEFINER) --------------------
-- The ONLY finance read source for an Accountant. Returns jsonb NUMBERS only:
-- total revenue, total paid, total unpaid, cash balance, order count. Never
-- rows of orders / customers / order_items. Re-checks has_financial_access()
-- per call, so an Accountant can only ever get aggregates for a branch they
-- were assigned to; a crafted request for another branch -> not_authorized.
create or replace function public.get_branch_finance_summary(
  p_branch_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_scope       uuid[];
  v_total_rev   numeric := 0;
  v_total_paid  numeric := 0;
  v_total_unp   numeric := 0;
  v_cash        numeric := 0;
  v_orders      bigint  := 0;
begin
  -- Scope = branches the caller may read finance for (super_admin = all;
  -- admin/accountant = assigned only).
  select coalesce(array_agg(id), '{}'::uuid[])
  into v_scope
  from public.branches b
  where public.has_financial_access(b.id);

  if p_branch_id is not null then
    -- Single-branch request: must be within scope or denied.
    if not (p_branch_id = any (v_scope)) then
      return jsonb_build_object('ok', false, 'error', 'not_authorized');
    end if;
    v_scope := array[p_branch_id];
  end if;

  select
    coalesce(sum(o.total_price), 0),
    sum(o.total_price) filter (where o.paid),
    sum(o.total_price) filter (where not o.paid),
    count(*) filter (where o.paid)
  into v_total_rev, v_total_paid, v_total_unp, v_orders
  from public.orders o
  where o.branch_id = any (v_scope);

  select coalesce(sum(cash_balance), 0)
  into v_cash
  from public.branches
  where id = any (v_scope);

  return jsonb_build_object(
    'ok', true,
    'total_revenue', v_total_rev,
    'total_paid', coalesce(v_total_paid, 0),
    'total_unpaid', coalesce(v_total_unp, 0),
    'cash_balance', v_cash,
    'orders_count', v_orders
  );
end;
$$;

-- 5) RLS: Accountant finance scope on branches (read-only) ----------------------
-- SELECT only the assigned branch row (name + cash_balance for the finance
-- filter + cash card). Operational tables (orders / customers / order_items /
-- employees / services / attendance / expenses): NO accountant policy
-- anywhere -> default DENY. No write policies for accountant -> read-only.
drop policy if exists "branches accountant scope read" on public.branches;
create policy "branches accountant scope read"
  on public.branches for select
  using (public.has_financial_access(id));

-- 6) Grants ----------------------------------------------------------------------
grant execute on function public.is_accountant() to authenticated;
grant execute on function public.has_financial_access(uuid) to authenticated;
grant execute on function public.get_branch_finance_summary(uuid) to authenticated;
