-- ============================================================================
-- 0011_branch_order_counters.sql
-- Per-branch sequential order-number counters.
--
-- Design notes:
--   * ONE counter per branch: `branch_id` is UNIQUE (a branch can never have
--     more than one counter row).
--   * The counter is seeded from the highest existing order_number per branch
--     (migration backfill), so existing numbering is never reset.
--   * Order numbers are issued ONLY through the security-definer RPC
--     `next_branch_order_number`, which increments the counter atomically
--     (upsert + row lock), so two employees of the same branch can never get
--     the same number.
--   * The `orders(branch_id, order_number)` unique constraint (0008) already
--     guarantees duplicate order numbers for one branch are impossible.
--   * Manual increases go through `increase_order_counter` (super admin only).
--     A BEFORE UPDATE trigger (`prevent_order_counter_decrease`) hard-blocks
--     any attempt to lower the counter, even at the SQL level.
--   * Every manual increase is recorded in branch_order_counter_audit.
--   * RLS: admins (super_admin/admin) may read counters and history; only
--     super_admin may write counters; branch staff have NO direct table access
--     (they consume numbers via the RPC, and the RPC enforces branch
--     isolation).
-- ============================================================================

-- 1) Counters table ----------------------------------------------------------
create table public.branch_order_counters (
  id                    uuid primary key default gen_random_uuid(),
  branch_id             uuid not null
    references public.branches(id)
    on delete cascade,
  current_order_number  bigint not null default 0 check (current_order_number >= 0),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (branch_id)
);

create trigger branch_order_counters_touch_updated_at
  before update on public.branch_order_counters
  for each row execute function public.touch_updated_at();

-- 2) Backfill from existing orders -------------------------------------------
-- Each branch starts at the highest order_number it already used, but never
-- below 4999, so the next generated number is at least #5000 (order numbers
-- always start from 5000). Branches with no orders start at 4999 → next #5000.
insert into public.branch_order_counters (branch_id, current_order_number)
select b.id, greatest(coalesce(max(o.order_number), 0), 4999)
from public.branches b
left join public.orders o on o.branch_id = b.id
group by b.id
on conflict (branch_id) do nothing;

-- 3) Audit / history ---------------------------------------------------------
create table public.branch_order_counter_audit (
  id              uuid primary key default gen_random_uuid(),
  branch_id       uuid not null references public.branches(id) on delete cascade,
  previous_value  bigint not null,
  new_value       bigint not null,
  changed_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now()
);

create index branch_order_counter_audit_branch_idx
  on public.branch_order_counter_audit (branch_id, created_at desc);

-- 4) Hard rule: the counter can NEVER be decreased --------------------------
create or replace function public.prevent_order_counter_decrease()
returns trigger
language plpgsql
as $$
begin
  if new.current_order_number is not null
     and old.current_order_number is not null
     and new.current_order_number < old.current_order_number then
    raise exception 'order counter cannot be decreased (% < %)',
      new.current_order_number, old.current_order_number;
  end if;
  return new;
end;
$$;

create trigger branch_order_counters_prevent_decrease
  before update on public.branch_order_counters
  for each row execute function public.prevent_order_counter_decrease();

-- 5) Atomic next-number RPC --------------------------------------------------
-- Issues the next order number for a branch. Concurrency-safe because the
-- upsert either inserts a fresh counter (seeded from existing orders) or
-- locks and increments the existing row; concurrent callers serialize on the
-- unique branch_id, so no two callers can ever receive the same number.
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
        and a.user_id = (select auth.uid())::uuid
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

-- 6) Super-admin increase RPC -------------------------------------------------
-- Manually raise a branch counter. Strictly increase-only, enforced here AND
-- by the prevent-decrease trigger. Writes an audit row. Returns jsonb so the
-- caller can surface localized messages.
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
    p_branch_id, v_old, p_new_value, (select auth.uid())
  );

  return jsonb_build_object(
    'ok', true, 'changed', true,
    'previous', v_old, 'current', p_new_value, 'next', p_new_value + 1
  );
end;
$$;

-- 7) RLS ---------------------------------------------------------------------
alter table public.branch_order_counters         enable row level security;
alter table public.branch_order_counter_audit    enable row level security;

-- Managers (super_admin + admin) may view counters/history; only the super
-- admin may change counters. Branch staff have no direct table access at all:
-- order numbers come exclusively from the security-definer RPC.
create policy "branch_order_counters admins select"
  on public.branch_order_counters for select
  using (public.is_admin());

create policy "branch_order_counters super_admin insert"
  on public.branch_order_counters for insert
  with check (public.is_super_admin());

create policy "branch_order_counters super_admin update"
  on public.branch_order_counters for update
  using (public.is_super_admin())
  with check (public.is_super_admin());

create policy "counter_audit admins select"
  on public.branch_order_counter_audit for select
  using (public.is_admin());

-- 8) Grants ------------------------------------------------------------------
grant execute on function public.next_branch_order_number(uuid) to authenticated;
grant execute on function public.increase_order_counter(uuid, bigint) to authenticated;