-- 0040_billing_payment_method.sql
--
-- Distinguish wallet checkout from embedded card-field checkout per payment.
-- The two flows create orders with different `payment_source` preferences, so
-- a pending order created for one flow must never be reused by the other.
--
-- Additive and idempotent: safe to re-run.

alter table public.billing_payments
  add column if not exists payment_method text not null default 'paypal';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.billing_payments'::regclass
      and conname = 'billing_payments_payment_method_check'
  ) then
    alter table public.billing_payments
      add constraint billing_payments_payment_method_check
      check (payment_method in ('paypal', 'card'));
  end if;
end
$$;
