-- ============================================================================
-- 0012_counters_start_from_5000.sql
-- Order numbers must always start from 5000.
--
-- Runs after 0011 (which seeded counters from the max existing order number,
-- falling back to 0 for empty branches). This raises every counter to a floor
-- of 4999 so the next issued number is at least #5000, and plants a counter
-- row for branches that have none (e.g. created after 0011 ran).
--
-- The `prevent_order_counter_decrease` trigger only blocks DEcreases, so
-- raising counters here is legal.
-- ============================================================================

-- Raise existing counters to at least 4999 (next number → #5000).
update public.branch_order_counters
set current_order_number = greatest(current_order_number, 4999);

-- Branches with no counter row yet (created after 0011): seed at 4999 using
-- their max existing order number as an upper bound, never below the floor.
insert into public.branch_order_counters (branch_id, current_order_number)
select b.id, greatest(coalesce(max(o.order_number), 0), 4999)
from public.branches b
left join public.orders o on o.branch_id = b.id
where not exists (
  select 1
  from public.branch_order_counters c
  where c.branch_id = b.id
)
group by b.id;