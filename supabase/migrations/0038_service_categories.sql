-- ============================================================================
-- 0038_service_categories.sql
-- Service categories (per branch).
--
--   * service_categories
--       Groups the branch service catalogue so the order form can show a
--       short, filterable list instead of one long alphabetical grid.
--       Categories are branch-scoped, exactly like `services`, so the
--       existing branch RLS helpers apply without new security logic.
--
--   * services.category_id (nullable)
--       Optional link. Existing services stay uncategorised, which keeps the
--       migration non-breaking: the UI renders them under "Uncategorised".
--       ON DELETE SET NULL means removing a category never destroys services.
--
--   * Both tables use soft deletes. A trashed category is filtered out of the
--       UI and its services are moved to "Uncategorised" by the app.
--
-- Apply AFTER 0037. Safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Categories
-- ---------------------------------------------------------------------------
create table if not exists public.service_categories (
  id          uuid primary key default gen_random_uuid(),
  branch_id   uuid not null references public.branches(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 80),
  sort_order  integer not null default 0,
  deleted_at  timestamptz,
  is_deleted  boolean generated always as (deleted_at is not null) stored,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists service_categories_branch_idx
  on public.service_categories (branch_id, sort_order);

-- One live category per name inside a branch (case/space insensitive).
create unique index if not exists service_categories_name_uniq
  on public.service_categories (branch_id, lower(btrim(name)))
  where deleted_at is null;

drop trigger if exists service_categories_touch_updated_at
  on public.service_categories;

create trigger service_categories_touch_updated_at
  before update on public.service_categories
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2) services.category_id
-- ---------------------------------------------------------------------------
alter table public.services
  add column if not exists category_id uuid
    references public.service_categories(id) on delete set null;

create index if not exists services_category_idx
  on public.services (branch_id, category_id);

-- ---------------------------------------------------------------------------
-- 3) Grants + RLS
-- ---------------------------------------------------------------------------
grant select, insert, update, delete
  on public.service_categories to authenticated;

alter table public.service_categories enable row level security;

-- Admins/super admins who may write the branch catalogue also manage the
-- branch categories. `can_write_table` already encodes the module permission.
drop policy if exists "service_categories admin scope"
  on public.service_categories;

create policy "service_categories admin scope"
  on public.service_categories for all
  using (public.can_write_table(branch_id, 'services'))
  with check (public.can_write_table(branch_id, 'services'));

-- Branch staff (and admins) can read the live categories of their branch so
-- the order form can group services.
drop policy if exists "service_categories read access"
  on public.service_categories;

create policy "service_categories read access"
  on public.service_categories for select
  using (
    deleted_at is null
    and public.has_branch_access(branch_id)
  );
