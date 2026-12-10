-- ============================================================================
-- 0008_orders.sql
-- Orders and order items for branch operations.
--
-- Design notes:
--   * orders belong to ONE branch (branch_id NOT NULL)
--   * orders can optionally link to a customer (customer_id nullable for walk-ins)
--   * orders track employee who created them
--   * status: pending | ready | completed | cancelled
--   * paid: boolean, payment_method: cash | card | other
--   * delivery: boolean, delivery_price, delivery_address
--   * subtotal = sum of order_items prices
--   * total_price = subtotal + delivery_price
--   * order_number: BIGINT, unique per branch (for human-readable order numbers)
--   * order_items snapshot service name & price at creation time
--   * basket_occupied tracks which baskets are currently in use per branch
--   * RLS: admins manage all; branch staff manage orders of their assigned branch
-- ============================================================================

-- 1) Orders ----------------------------------------------------------------
create table public.orders (
    id              uuid primary key default gen_random_uuid(),
    order_number    bigint not null,
    branch_id       uuid not null references public.branches(id) on delete cascade,
    customer_id     uuid references public.customers(id) on delete set null,
    employee_id     uuid references public.employees(id) on delete set null,

    status          varchar(20) not null default 'pending'
        check (status in ('pending', 'ready', 'completed', 'cancelled')),

    paid            boolean not null default false,
    payment_method  varchar(20) default 'cash'
        check (payment_method in ('cash', 'card', 'other')),

    delivery        boolean not null default false,
    delivery_price  numeric(10,2) not null default 0 check (delivery_price >= 0),
    delivery_address text,

    subtotal        numeric(10,2) not null default 0 check (subtotal >= 0),
    total_price     numeric(10,2) not null default 0 check (total_price >= 0),

    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now(),
    completed_at    timestamptz,

    unique (branch_id, order_number)
);

create index orders_branch_created_idx
    on public.orders (branch_id, created_at desc);

create index orders_branch_order_number_idx on public.orders (branch_id , order_number)

create index orders_branch_status_idx
    on public.orders (branch_id, status)
    where status in ('pending', 'ready');

create trigger orders_touch_updated_at
    before update on public.orders
    for each row execute function public.touch_updated_at();

-- 2) Order Items -----------------------------------------------------------
create table public.order_items (
    id              uuid primary key default gen_random_uuid(),
    order_id        uuid not null
        references public.orders(id)
        on delete cascade,
    service_id      uuid not null
        references public.services(id)
        on delete restrict,

    -- Snapshot of the service at order creation
    service_name    varchar(255) not null,
    unit_price      numeric(10,2) not null check (unit_price >= 0),

    quantity        integer not null default 1 check (quantity > 0),
    serial_number   integer,
    basket_numbers  text[], -- array of basket numbers (optional)

    created_at      timestamptz not null default now()
);

create index order_items_order_idx
    on public.order_items (order_id);

-- 3) Basket Occupied -------------------------------------------------------
-- Tracks which baskets are currently occupied in a branch
-- Released when order is completed, cancelled, or deleted
create table public.basket_occupied (
    id              uuid primary key default gen_random_uuid(),
    branch_id       uuid not null
        references public.branches(id)
        on delete cascade,
    basket_number   varchar(50) not null,
    order_item_id   uuid not null
        references public.order_items(id)
        on delete cascade,
    occupied_at     timestamptz not null default now(),

    unique (branch_id, basket_number)
);

create index basket_occupied_branch_idx
    on public.basket_occupied (branch_id);

-- 4) RLS -------------------------------------------------------------------
alter table public.orders         enable row level security;
alter table public.order_items    enable row level security;
alter table public.basket_occupied enable row level security;

-- Orders: admins manage all; branch staff manage their branch's orders
create policy "orders admins all"
    on public.orders for all
    using (public.is_admin())
    with check (public.is_admin());

create policy "orders branch staff all"
    on public.orders for all
    using (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = orders.branch_id
              and a.user_id = (select auth.uid())::uuid
        )
    )
    with check (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = orders.branch_id
              and a.user_id = (select auth.uid())::uuid
        )
    );

-- Order Items: inherit access via order's branch_id
create policy "order_items admins all"
    on public.order_items for all
    using (public.is_admin())
    with check (public.is_admin());

create policy "order_items branch staff all"
    on public.order_items for all
    using (
        exists (
            select 1
            from public.orders o
            join public.branch_user_access a on a.branch_id = o.branch_id
            where o.id = order_items.order_id
              and a.user_id = (select auth.uid())::uuid
        )
    )
    with check (
        exists (
            select 1
            from public.orders o
            join public.branch_user_access a on a.branch_id = o.branch_id
            where o.id = order_items.order_id
              and a.user_id = (select auth.uid())::uuid
        )
    );

-- Basket Occupied: same pattern
create policy "basket_occupied admins all"
    on public.basket_occupied for all
    using (public.is_admin())
    with check (public.is_admin());

create policy "basket_occupied branch staff all"
    on public.basket_occupied for all
    using (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = basket_occupied.branch_id
              and a.user_id = (select auth.uid())::uuid
        )
    )
    with check (
        exists (
            select 1
            from public.branch_user_access a
            where a.branch_id = basket_occupied.branch_id
              and a.user_id = (select auth.uid())::uuid
        )
    );