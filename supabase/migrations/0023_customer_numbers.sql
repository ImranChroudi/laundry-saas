-- ============================================================================
-- 0023_customer_numbers.sql
-- Global sequential customer numbers ("Customer ID").
--
-- Design notes (mirrors 0007/0011 conventions exactly):
--   * A `customer_number` is a numeric, globally unique, never-reused
--     identifier for a customer. It is generated ONLY by the DATABASE
--     (sequence + column DEFAULT via nextval) — never by the frontend, never
--     derived from the phone, never random.
--   * The sequence starts at 1000. There is no zero padding in the DB; the
--     5-digit display (`01000`) is pure presentation applied client-side.
--   * Existing customers are backfilled in creation order (oldest first,
--     tie-break by id), INCLUDING soft-deleted ones, so numbering is stable
--     and order history is never affected.
--   * Uniqueness is guaranteed by the DB itself through the unique index
--     `customers_customer_number_idx`; because every value comes from
--     nextval(), concurrent inserts can never collide.
--   * Phone deduplication (same phone => same customer) is enforced at the
--     backend/app layer per branch (`src/actions/customers.ts`,
--     `src/actions/orders.ts`) by normalizing phones (+212XXXXXX) before
--     comparing. A global UNIQUE on phone is intentionally NOT added: phone
--     is nullable and reusing a number across branches stays allowed.
--   * Lookup support: within-branch index by phone for returning customers.
--
-- Run in the Supabase Dashboard → SQL Editor after 0022.
-- ============================================================================

-- 1) Sequence -----------------------------------------------------------------
create sequence public.customer_number_seq
  as bigint
  start with 1000
  increment by 1
  no maxvalue
  cache 1;

-- 2) Column -------------------------------------------------------------------
alter table public.customers
  add column customer_number bigint;

-- 3) Backfill existing customers ----------------------------------------------
-- Oldest-first so numbering reflects when each customer first appeared. Values
-- are globally unique across all branches (one shared sequence).
with numbered as (
  select
    id,
    row_number() over (order by created_at, id) + 999 as n
  from public.customers
  where customer_number is null
)
update public.customers c
set customer_number = numbered.n
from numbered
where c.id = numbered.id;

-- Start the sequence so the next generated number continues from the highest
-- assigned value (999 when the table was empty -> first new number is #1000).
select setval(
  'public.customer_number_seq',
  greatest((select coalesce(max(customer_number), 999) from public.customers), 999),
  true
);

-- 4) NOT NULL + always-from-sequence ------------------------------------------
alter table public.customers
  alter column customer_number set not null,
  alter column customer_number set default nextval('public.customer_number_seq');

-- 5) Correctness guarantee: numbers are never repeated ------------------------
create unique index customers_customer_number_idx
  on public.customers (customer_number);

-- 6) Lookup support for returning customers (this branch) ---------------------
create index customers_branch_phone_idx
  on public.customers (branch_id, phone)
  where deleted_at is null;