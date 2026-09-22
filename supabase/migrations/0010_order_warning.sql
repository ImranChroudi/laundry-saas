-- ============================================================================
-- 0010_order_warning.sql
-- Storage warning for orders older than 30 days.
--
-- IMPORTANT: this is INFORMATIONAL ONLY.
--   * "customer_warned_at" records WHEN the employee warned the customer.
--   * The +10 DH / +10 DH-per-10-days storage fee is NEVER stored on the
--     order. Order totals, payment info and branch cash are untouched.
--   * Order age and the informational warning amount are computed at
--     read-time from created_at; no day counters are stored.
-- ============================================================================

alter table public.orders
    add column customer_warned_at timestamptz;

create index orders_warned_idx
    on public.orders (customer_warned_at)
    where customer_warned_at is not null;