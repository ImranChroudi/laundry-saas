-- ============================================================================
-- 0009_order_cash_sync.sql
-- Atomic cash synchronization with orders.
--
-- Design:
--   * Add order_id to branch_cash_log for audit trail
--   * Create sync function that runs in a single transaction
--   * Uses advisory locks to prevent concurrent modifications
--   * Calculates exact cash difference based on old/new paid/total
-- ============================================================================

-- 1) Add order_id to branch_cash_log for audit trail
alter table public.branch_cash_log
    add column if not exists order_id uuid references public.orders(id) on delete set null;

create index branch_cash_log_order_idx
    on public.branch_cash_log (order_id);

-- 2) Helper function: calculate cash contribution of an order
-- Returns: amount that should be in cash from this order (0 if unpaid, total_price if paid)
create or replace function public.order_cash_contribution(p_order_id uuid)
returns numeric
language sql
stable
as $$
    select case when paid then total_price else 0 end
    from public.orders
    where id = p_order_id;
$$;

-- 3) Main sync function: atomically update order and branch cash
-- Returns: new cash balance
create or replace function public.sync_order_and_cash(
    p_order_id uuid,
    p_branch_id uuid,
    p_new_paid boolean,
    p_new_total_price numeric,
    p_user_id uuid
)
returns numeric
language plpgsql
security definer
as $$
declare
    v_old_paid boolean;
    v_old_total numeric;
    v_old_contribution numeric;
    v_new_contribution numeric;
    v_cash_delta numeric;
    v_new_balance numeric;
    v_lock_key bigint;
begin
    -- Advisory lock on branch to prevent concurrent cash modifications
    -- Hash branch_id to a 64-bit integer for pg_advisory_xact_lock
    v_lock_key := ('x' || substr(md5(p_branch_id::text), 1, 16))::bit(64)::bigint;
    perform pg_advisory_xact_lock(v_lock_key);

    -- 1. Read existing order (for update, this is the old state)
    if p_order_id is not null then
        select paid, total_price
        into v_old_paid, v_old_total
        from public.orders
        where id = p_order_id
        for update; -- row-level lock
    else
        -- Creating new order: no old contribution
        v_old_paid := false;
        v_old_total := 0;
    end if;

    -- 2. Calculate old and new cash contributions
    v_old_contribution := case when v_old_paid then v_old_total else 0 end;
    v_new_contribution := case when p_new_paid then p_new_total_price else 0 end;
    v_cash_delta := v_new_contribution - v_old_contribution;

    -- 3. Update branch cash if there's a delta
    if v_cash_delta != 0 then
        update public.branches
        set cash_balance = cash_balance + v_cash_delta
        where id = p_branch_id
        returning cash_balance
        into v_new_balance;

        if not found then
            raise exception 'Branch % not found', p_branch_id;
        end if;

        -- 4. Log the cash movement with order reference
        insert into public.branch_cash_log (branch_id, amount, note, created_by, order_id)
        values (
            p_branch_id,
            v_cash_delta,
            case
                when p_order_id is null then 'New paid order #' || floor(p_new_total_price)::text
                when v_old_paid and not p_new_paid then 'Order payment reversed'
                when not v_old_paid and p_new_paid then 'Order marked as paid'
                when v_old_paid and p_new_paid and p_new_total_price > v_old_total then 'Order total increased'
                when v_old_paid and p_new_paid and p_new_total_price < v_old_total then 'Order total decreased'
                else 'Order cash sync'
            end,
            p_user_id,
            p_order_id
        );
    else
        -- No cash change, just get current balance
        select cash_balance into v_new_balance from public.branches where id = p_branch_id;
    end if;

    return v_new_balance;
end;
$$;

-- 4) Create order with atomic cash sync
create or replace function public.create_order_with_cash(
    p_branch_id uuid,
    p_order_number bigint,
    p_customer_id uuid,
    p_employee_id uuid,
    p_status varchar,
    p_paid boolean,
    p_payment_method varchar,
    p_delivery boolean,
    p_delivery_price numeric,
    p_delivery_address text,
    p_subtotal numeric,
    p_total_price numeric,
    p_user_id uuid,
    p_items jsonb  -- array of {service_id, service_name, unit_price, quantity, serial_number, basket_numbers}
)
returns uuid
language plpgsql
security definer
as $$
declare
    v_order_id uuid;
    v_item record;
    v_basket text;
begin
    -- Advisory lock on branch
    perform pg_advisory_xact_lock(('x' || substr(md5(p_branch_id::text), 1, 16))::bit(64)::bigint);

    -- 1. Insert order
    insert into public.orders (
        branch_id, order_number, customer_id, employee_id,
        status, paid, payment_method,
        delivery, delivery_price, delivery_address,
        subtotal, total_price
    ) values (
        p_branch_id, p_order_number, p_customer_id, p_employee_id,
        p_status, p_paid, p_payment_method,
        p_delivery, p_delivery_price, p_delivery_address,
        p_subtotal, p_total_price
    ) returning id into v_order_id;

    -- 2. Insert order items
    for v_item in select * from jsonb_array_elements(p_items)
    loop
        insert into public.order_items (
            order_id, service_id, service_name, unit_price,
            quantity, serial_number, basket_numbers
        ) values (
            v_order_id,
            (v_item->>'service_id')::uuid,
            v_item->>'service_name',
            (v_item->>'unit_price')::numeric,
            (v_item->>'quantity')::int,
            (v_item->>'serial_number')::int,
            (v_item->>'basket_numbers')::text[]
        );
    end loop;

    -- 3. Occupy baskets
    for v_item in select * from jsonb_array_elements(p_items)
    loop
        if v_item->'basket_numbers' is not null then
            for v_basket in select jsonb_array_elements_text(v_item->'basket_numbers')
            loop
                insert into public.basket_occupied (branch_id, basket_number, order_item_id)
                select p_branch_id, v_basket, oi.id
                from public.order_items oi
                where oi.order_id = v_order_id
                  and oi.service_id = (v_item->>'service_id')::uuid
                  and oi.unit_price = (v_item->>'unit_price')::numeric
                  and oi.quantity = (v_item->>'quantity')::int
                limit 1
                on conflict (branch_id, basket_number) do nothing;
            end loop;
        end if;
    end loop;

    -- 4. Sync cash (handles paid orders)
    perform public.sync_order_and_cash(v_order_id, p_branch_id, p_paid, p_total_price, p_user_id);

    return v_order_id;
end;
$$;

-- 5) Update order with atomic cash sync
create or replace function public.update_order_with_cash(
    p_order_id uuid,
    p_branch_id uuid,
    p_customer_id uuid,
    p_employee_id uuid,
    p_status varchar,
    p_paid boolean,
    p_payment_method varchar,
    p_delivery boolean,
    p_delivery_price numeric,
    p_delivery_address text,
    p_subtotal numeric,
    p_total_price numeric,
    p_user_id uuid,
    p_items jsonb
)
returns void
language plpgsql
security definer
as $$
declare
    v_old_total numeric;
    v_old_paid boolean;
    v_item record;
    v_basket text;
begin
    -- Advisory lock on branch
    perform pg_advisory_xact_lock(('x' || substr(md5(p_branch_id::text), 1, 16))::bit(64)::bigint);

    -- 1. Get old order state (row lock)
    select paid, total_price
    into v_old_paid, v_old_total
    from public.orders
    where id = p_order_id
    for update;

    -- 2. Update order
    update public.orders
    set customer_id = p_customer_id,
        employee_id = p_employee_id,
        status = p_status,
        paid = p_paid,
        payment_method = p_payment_method,
        delivery = p_delivery,
        delivery_price = p_delivery_price,
        delivery_address = p_delivery_address,
        subtotal = p_subtotal,
        total_price = p_total_price,
        completed_at = case when p_status = 'completed' then now() else null end,
        updated_at = now()
    where id = p_order_id;

    -- 3. Replace order items (delete + insert)
    delete from public.order_items where order_id = p_order_id;

    for v_item in select * from jsonb_array_elements(p_items)
    loop
        insert into public.order_items (
            order_id, service_id, service_name, unit_price,
            quantity, serial_number, basket_numbers
        ) values (
            p_order_id,
            (v_item->>'service_id')::uuid,
            v_item->>'service_name',
            (v_item->>'unit_price')::numeric,
            (v_item->>'quantity')::int,
            (v_item->>'serial_number')::int,
            (v_item->>'basket_numbers')::text[]
        );
    end loop;

    -- 4. Sync baskets (delete old + insert new)
    delete from public.basket_occupied
    where order_item_id in (select id from public.order_items where order_id = p_order_id);

    for v_item in select * from jsonb_array_elements(p_items)
    loop
        if v_item->'basket_numbers' is not null then
            for v_basket in select jsonb_array_elements_text(v_item->'basket_numbers')
            loop
                insert into public.basket_occupied (branch_id, basket_number, order_item_id)
                select p_branch_id, v_basket, oi.id
                from public.order_items oi
                where oi.order_id = p_order_id
                  and oi.service_id = (v_item->>'service_id')::uuid
                  and oi.unit_price = (v_item->>'unit_price')::numeric
                  and oi.quantity = (v_item->>'quantity')::int
                limit 1
                on conflict (branch_id, basket_number) do nothing;
            end loop;
        end if;
    end loop;

    -- 5. Sync cash atomically
    perform public.sync_order_and_cash(p_order_id, p_branch_id, p_paid, p_total_price, p_user_id);
end;
$$;

-- 6) Delete order with atomic cash sync
create or replace function public.delete_order_with_cash(
    p_order_id uuid,
    p_branch_id uuid,
    p_user_id uuid
)
returns void
language plpgsql
security definer
as $$
declare
    v_paid boolean;
    v_total numeric;
begin
    -- Advisory lock on branch
    perform pg_advisory_xact_lock(('x' || substr(md5(p_branch_id::text), 1, 16))::bit(64)::bigint);

    -- 1. Get order state (row lock)
    select paid, total_price
    into v_paid, v_total
    from public.orders
    where id = p_order_id
    for update;

    -- 2. Sync cash (reverses if paid)
    perform public.sync_order_and_cash(p_order_id, p_branch_id, false, 0, p_user_id);

    -- 3. Delete order (cascades to items, basket_occupied)
    delete from public.orders where id = p_order_id;
end;
$$;

-- 7) Grant execute to authenticated users
grant execute on function public.sync_order_and_cash to authenticated;
grant execute on function public.create_order_with_cash to authenticated;
grant execute on function public.update_order_with_cash to authenticated;
grant execute on function public.delete_order_with_cash to authenticated;