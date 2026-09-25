-- ============================================================================
-- 0020_fix_cash_balance_source.sql
-- Update get_finance_report to use branch_cash table (single source of truth)
-- ============================================================================

-- Update get_finance_report to use branch_cash table instead of branches.cash_balance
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

  -- Use branch_cash table (single source of truth)
  select coalesce(sum(c.balance), 0)
  into v_cash
  from public.branch_cash c
  where c.branch_id = any (v_scope);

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
      c.balance               as cash_balance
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
    left join public.branch_cash c on c.branch_id = b.id
    where b.id = any (v_scope)
    group by b.id, b.name, c.balance, e.expenses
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