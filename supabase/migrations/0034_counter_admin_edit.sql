-- ============================================================================
-- 0034_counter_admin_edit.sql
-- Allow branch admins to edit order-number counters.
--
-- Previously only `super_admin` could raise a branch counter. This migration
-- widens the RPC so a regular `admin` may edit the counter of a branch they are
-- assigned to (mirrors `has_branch_access`). Super admins keep global access.
--
-- Everything else stays the same:
--   * the counter can only be increased (`prevent_order_counter_decrease`),
--   * every change is written to `branch_order_counter_audit`,
--   * branch employees / accountants still cannot edit counters.
-- ============================================================================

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
  v_is_manager boolean;
begin
  -- Super admins and branch admins may edit; accountants and branch staff may
  -- not. `has_branch_access` further restricts admins to their own branches and
  -- grants super admins global scope.
  select exists (
    select 1
    from public.profiles p
    where p.id = public.current_profile_id()
      and p.is_active = true
      and p.role in ('super_admin', 'admin')
  ) into v_is_manager;

  if not v_is_manager or not public.has_branch_access(p_branch_id) then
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

grant execute on function public.increase_order_counter(uuid, bigint) to authenticated;

-- The branch page lazily creates the counter row (seeded from the highest
-- existing order) when a branch does not have one yet. Allow branch admins to
-- do that for their own branches; updates still go through the audited RPC.
drop policy if exists "branch_order_counters super_admin insert"
  on public.branch_order_counters;

create policy "branch_order_counters managers insert"
  on public.branch_order_counters for insert
  with check (
    public.has_branch_access(branch_id)
    and exists (
      select 1
      from public.profiles p
      where p.id = public.current_profile_id()
        and p.is_active = true
        and p.role in ('super_admin', 'admin')
    )
  );

