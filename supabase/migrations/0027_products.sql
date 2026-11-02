-- ============================================================================
-- 0027_products.sql
-- Retail products per branch + product sales.
-- ============================================================================

-- 1) Products ---------------------------------------------------------------
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  branch_id   uuid not null references public.branches(id) on delete cascade,
  name        text not null,
  price       numeric(10,2) not null check (price >= 0),
  quantity    integer not null default 0 check (quantity >= 0),
  photo_url   text,
  is_deleted  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists products_branch_idx on public.products (branch_id);

create trigger products_touch_updated_at
  before update on public.products
  for each row execute function public.touch_updated_at();

-- 2) Product sales ----------------------------------------------------------
create table if not exists public.product_sales (
  id           uuid primary key default gen_random_uuid(),
  branch_id    uuid not null references public.branches(id) on delete cascade,
  employee_id  uuid references public.employees(id) on delete set null,
  total_price  numeric(12,2) not null default 0,
  created_at   timestamptz not null default now()
);

create index if not exists product_sales_branch_created_idx
  on public.product_sales (branch_id, created_at desc);

create table if not exists public.product_sale_items (
  id          uuid primary key default gen_random_uuid(),
  sale_id     uuid not null references public.product_sales(id) on delete cascade,
  product_id  uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price  numeric(10,2) not null,
  quantity    integer not null check (quantity > 0)
);

create index if not exists product_sale_items_sale_idx on public.product_sale_items (sale_id);

-- 3) RLS -------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.product_sales enable row level security;
alter table public.product_sale_items enable row level security;

-- products: admins manage all in scope; branch employees read live products of their branch.
create policy "products admins all"
  on public.products for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "products branch staff read live"
  on public.products for select
  using (
    (is_deleted = false)
    and exists (
      select 1 from public.branch_user_access a
      where a.branch_id = products.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  );

-- product_sales: admins read in scope; branch employees insert+read their branch.
create policy "product_sales admins read"
  on public.product_sales for select
  using (public.is_admin());

create policy "product_sales branch staff read"
  on public.product_sales for select
  using (
    exists (
      select 1 from public.branch_user_access a
      where a.branch_id = product_sales.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  );

create policy "product_sales branch staff insert"
  on public.product_sales for insert
  with check (
    exists (
      select 1 from public.branch_user_access a
      where a.branch_id = product_sales.branch_id
        and a.user_id = (select auth.uid())::uuid
    )
  );

-- product_sale_items follow their sale.
create policy "product_sale_items admins read"
  on public.product_sale_items for select
  using (public.is_admin());

create policy "product_sale_items branch staff read"
  on public.product_sale_items for select
  using (
    exists (
      select 1 from public.product_sales s
      join public.branch_user_access a on a.branch_id = s.branch_id
      where s.id = product_sale_items.sale_id
        and a.user_id = (select auth.uid())::uuid
    )
  );

create policy "product_sale_items branch staff insert"
  on public.product_sale_items for insert
  with check (
    exists (
      select 1 from public.product_sales s
      join public.branch_user_access a on a.branch_id = s.branch_id
      where s.id = product_sale_items.sale_id
        and a.user_id = (select auth.uid())::uuid
    )
  );

-- 4) Storage bucket for product photos -------------------------------
insert into storage.buckets (id, name, public)
values ('product-photos', 'product-photos', true)
on conflict (id) do nothing;

create policy "product photos public read"
  on storage.objects for select
  using (bucket_id = 'product-photos');

create policy "product photos admin write"
  on storage.objects for insert
  with check (bucket_id = 'product-photos' and public.is_admin());

create policy "product photos admin update"
  on storage.objects for update
  using (bucket_id = 'product-photos' and public.is_admin());

create policy "product photos admin delete"
  on storage.objects for delete
  using (bucket_id = 'product-photos' and public.is_admin());