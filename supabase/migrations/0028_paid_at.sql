-- Add paid_at to orders to record when payment actually happened.
alter table public.orders
  add column if not exists paid_at timestamptz;

-- Backfill: orders already paid get paid_at = created_at (best effort).
update public.orders
set paid_at = created_at
where paid = true and paid_at is null;