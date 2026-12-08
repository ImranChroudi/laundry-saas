-- ============================================================================
-- 0036_order_locations.sql
-- Customer location for online orders.
--
--   * pickup_address / pickup_lat / pickup_lng
--       Where the laundry should collect the items. Optional: an empty
--       pickup address means the customer drops the laundry off at the branch.
--   * delivery_lat / delivery_lng
--       GPS coordinates captured from the browser for the delivery address.
--       (`delivery_address` already exists from 0008_orders.sql.)
--
-- Coordinates are nullable and come from the browser Geolocation API only
-- after the customer explicitly allows it. They are used to render a map link
-- for branch staff; no external geocoding service is required.
--
-- Apply AFTER 0035. Safe to re-run.
-- ============================================================================

alter table public.orders
  add column if not exists pickup_address text;

alter table public.orders
  add column if not exists pickup_lat numeric(10, 7)
    check (pickup_lat is null or pickup_lat between -90 and 90);

alter table public.orders
  add column if not exists pickup_lng numeric(10, 7)
    check (pickup_lng is null or pickup_lng between -180 and 180);

alter table public.orders
  add column if not exists delivery_lat numeric(10, 7)
    check (delivery_lat is null or delivery_lat between -90 and 90);

alter table public.orders
  add column if not exists delivery_lng numeric(10, 7)
    check (delivery_lng is null or delivery_lng between -180 and 180);

-- ============================================================================
-- Verify after running:
--   select column_name, data_type from information_schema.columns
--    where table_name = 'orders'
--      and column_name in ('pickup_address','pickup_lat','pickup_lng',
--                          'delivery_lat','delivery_lng');
-- ============================================================================
