-- ============================================================================
-- 0022_post_audit_cash_and_softdelete.sql
-- Post-audit reconciliation:
--   1) branches.cash_balance is the SINGLE source of truth for branch cash.
--      The branch_cash mirror table is dropped; get_finance_report is
--      rewritten to read branches.cash_balance instead of branch_cash.
--   2) branch_cash_log (audit trail) keeps the live shape (incl. order_id)
--      and becomes the only cash movement ledger.
--   3) orders.gain the soft-delete columns that exist in the live DB but are
--      missing from migrations, so migrations match production.
--   4) Grant hygiene: no execute for PUBLIC on financial/attendance RPCs.
--
-- All statements are idempotent (safe to re-run / paste into the SQL editor).
-- ============================================================================

-- ── 1) Orders soft-delete columns ────────────────────────────────────────────
alter table public.orders
    add column if not exists is_deleted boolean not null default false;

alter table public.orders
    add column if not exists deleted_at timestamptz;

alter table public.orders
    add column if not exists deleted_by uuid
        references public.profiles(id)
        on delete set null;

create index if not exists orders_is_deleted_idx
    on public.orders (branch_id, is_deleted);

-- ── 2) branch_cash_log: audit ledger (create if missing, sync shape) ────────
create table if not exists public.branch_cash_log (
    id              uuid primary key default gen_random_uuid(),
    branch_id       uuid not null
        references public.branches(id)
        on delete cascade,
    amount          numeric(12,2) not null,
    note            text,
    created_by      uuid
        references public.profiles(id)
        on delete set null,
    order_id        uuid
        references public.orders(id)
        on delete set null,
    created_at      timestamptz not null default now()
);

alter table public.branch_cash_log
    add column if not exists order_id uuid
        references public.orders(id)
        on delete set null;

create index if not exists branch_cash_log_branch_idx
    on public.branch_cash_log (branch_id, created_at desc);

create index if not exists branch_cash_log_order_idx
    on public.branch_cash_log (order_id);

alter table public.branch_cash_log enable row level security;

drop policy if exists "branch_cash_log admin read" on public.branch_cash_log;
create policy "branch_cash_log admin read"
    on public.branch_cash_log for select
    using (public.has_financial_access(branch_id));

drop policy if exists "branch_cash_log branch_employee insert" on public.branch_cash_log;
create policy "branch_cash_log branch_employee insert"
    on public.branch_cash_log for insert
    with check (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = branch_cash_log.branch_id
              and a.user_id = (select auth.uid())::uuid
        )
    );

grant select, insert on public.branch_cash_log to authenticated;

-- ── 3) Drop the branch_cash mirror (single source = branches.cash_balance) ──
drop table if exists public.branch_cash;

-- ── 4) Rewrite get_finance_report to use branches.cash_balance ──────────────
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

  -- branches.cash_balance is the single source of truth.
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

-- ── 5) Grant hygiene: deny PUBLIC; keep explicit authenticated grants ──────
revoke execute on function public.get_finance_report(uuid, timestamptz, timestamptz, text) from public;
revoke execute on function public.branch_check_in(uuid, uuid) from public;
revoke execute on function public.branch_check_out(uuid, uuid) from public;
revoke execute on function public.is_super_admin() from public;
revoke execute on function public.is_admin() from public;
revoke execute on function public.has_branch_access(uuid) from public;
revoke execute on function public.has_financial_access(uuid) from public;