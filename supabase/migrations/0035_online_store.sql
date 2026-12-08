-- ============================================================================
-- 0035_online_store.sql
-- Customer-facing online store (public storefront + pickup/delivery requests).
--
--   * store_settings : one row per organization. Branding, contact details,
--                      default fulfilling branch, delivery fee and visibility.
--                      The public URL is /store/<organizations.slug>, so the
--                      slug is reused instead of duplicated here.
--   * orders.source   : 'walk_in' (staff) or 'online' (customer request).
--   * orders.customer_note : free-text instructions typed by the customer.
--
-- Security: both the public storefront and the admin settings UI go through
-- the service-role client on the server, so RLS is enabled with no policies
-- (closed to anon/authenticated clients), like plans/organization_features.
--
-- Apply AFTER 0034. Safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) store_settings
-- ---------------------------------------------------------------------------
create table if not exists public.store_settings (
  organization_id  uuid primary key
                   references public.organizations(id) on delete cascade,
  is_published     boolean not null default false,
  display_name     text,
  tagline          text,
  description      text,
  logo_url         text,
  cover_url        text,
  phone            text,
  whatsapp         text,
  address          text,
  city             text,
  opening_hours    text,
  default_branch_id uuid
                   references public.branches(id) on delete set null,
  offers_delivery  boolean not null default false,
  delivery_fee     numeric(10, 2) not null default 0
                   check (delivery_fee >= 0),
  min_order        numeric(10, 2) not null default 0
                   check (min_order >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists store_settings_branch_idx
  on public.store_settings (default_branch_id);

drop trigger if exists store_settings_touch_updated_at on public.store_settings;
create trigger store_settings_touch_updated_at
  before update on public.store_settings
  for each row execute function public.touch_updated_at();

alter table public.store_settings enable row level security;

-- ---------------------------------------------------------------------------
-- 2) orders: where the order came from + the customer's note
-- ---------------------------------------------------------------------------
alter table public.orders
  add column if not exists source text not null default 'walk_in';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_source_check'
  ) then
    alter table public.orders
      add constraint orders_source_check
      check (source in ('walk_in', 'online'));
  end if;
end $$;

alter table public.orders
  add column if not exists customer_note text;

create index if not exists orders_source_idx
  on public.orders (organization_id, source, created_at desc);

-- ---------------------------------------------------------------------------
-- 3) Feature flag: give online_store to the paid plans only.
--    (Super admins can still turn it off per plan/organization; starter plans
--    can be upgraded later without another migration.)
-- ---------------------------------------------------------------------------
update public.plans
set features = array_append(features, 'online_store'),
    updated_at = now()
where id in ('business', 'enterprise')
  and not ('online_store' = any(features));

-- ============================================================================
-- Verify after running:
--   select * from public.store_settings;
--   select column_name from information_schema.columns
--    where table_name = 'orders' and column_name in ('source', 'customer_note');
-- ============================================================================


alter table orders add column if not exists location text default null  