-- Allow decimal quantities for order items
alter table public.order_items
  alter column quantity type numeric(10,2);

alter table public.order_items
  drop constraint if exists order_items_quantity_check;

alter table public.order_items
  add constraint order_items_quantity_check check (quantity > 0);
