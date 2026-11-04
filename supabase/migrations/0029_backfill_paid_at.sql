-- Backfill paid_at for historical orders.
-- Rule:
--   * If the order has a completed_at timestamp, treat that as the payment date.
--   * Otherwise, if the order is paid, use created_at as the payment date.

create or replace function public.backfill_paid_at()
returns void
language sql
as $$
  update public.orders
  set paid_at = completed_at
  where paid = true
    and completed_at is not null
    and paid_at is null;

  update public.orders
  set paid_at = created_at
  where paid = true
    and completed_at is null
    and paid_at is null;
$$;

select public.backfill_paid_at();