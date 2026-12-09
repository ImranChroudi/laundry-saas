-- ============================================================================
-- 0037_store_catalog.sql
-- Storefront catalogue controls + branch location.
--
--   * branches.address / map_url / latitude / longitude
--       Physical location of the branch, including a Google Maps share link.
--       Coordinates are extracted by the app from the pasted link.
--   * services.image_url
--       Optional cover image shown on the public storefront.
--   * services.show_in_store (default true)
--       Whether the service is listed publicly. Existing services stay
--       visible to keep the current storefront working.
--   * products.show_in_store (default false)
--       Retail products are opt-in: nothing is published by accident.
--
-- Apply AFTER 0036. Safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Branch location
-- ---------------------------------------------------------------------------
alter table public.branches add column if not exists address text;

alter table public.branches add column if not exists map_url text;

alter table public.branches add column if not exists latitude numeric(10, 7)
  check (latitude is null or latitude between -90 and 90);

alter table public.branches add column if not exists longitude numeric(10, 7)
  check (longitude is null or longitude between -180 and 180);

-- ---------------------------------------------------------------------------
-- 2) Service storefront fields
-- ---------------------------------------------------------------------------
alter table public.services add column if not exists image_url text;

alter table public.services
  add column if not exists show_in_store boolean not null default true;

create index if not exists services_store_idx
  on public.services (branch_id, show_in_store)
  where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 3) Product storefront field
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists show_in_store boolean not null default false;

create index if not exists products_store_idx
  on public.products (branch_id, show_in_store)
  where is_deleted = false;

-- ---------------------------------------------------------------------------
-- 4) Storage bucket for service images (public read, admin write)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('service-photos', 'service-photos', true)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'service photos public read'
  ) then
    create policy "service photos public read"
      on storage.objects for select
      using (bucket_id = 'service-photos');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'service photos admin write'
  ) then
    create policy "service photos admin write"
      on storage.objects for insert
      with check (bucket_id = 'service-photos' and public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'service photos admin update'
  ) then
    create policy "service photos admin update"
      on storage.objects for update
      using (bucket_id = 'service-photos' and public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'service photos admin delete'
  ) then
    create policy "service photos admin delete"
      on storage.objects for delete
      using (bucket_id = 'service-photos' and public.is_admin());
  end if;
end $$;

-- ============================================================================
-- Verify after running:
--   select column_name from information_schema.columns
--    where table_name = 'branches'
--      and column_name in ('address','map_url','latitude','longitude');
--   select column_name from information_schema.columns
--    where table_name = 'services'
--      and column_name in ('image_url','show_in_store');
--   select column_name from information_schema.columns
--    where table_name = 'products' and column_name = 'show_in_store';
-- ============================================================================
