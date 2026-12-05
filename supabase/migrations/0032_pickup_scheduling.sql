-- 0032_pickup_scheduling.sql
-- Pressia-style "date de retrait": every order can carry the date/time the
-- customer is expected to pick it up. Used by the order form, the order list
-- (late badge + filter) and the reports.
--
-- Safe to re-run.

alter table public.orders
  add column if not exists pickup_at timestamptz;

create index if not exists orders_branch_pickup_idx
  on public.orders (branch_id, pickup_at)
  where pickup_at is not null and is_deleted = false;
