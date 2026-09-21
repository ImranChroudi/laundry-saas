"use server";

import { revalidatePath } from "next/cache";

import { requireBranch } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import {
  orderIdSchema,
  orderSchema,
  updateOrderSchema,
  type OrderValues,
} from "@/lib/validators/branch-operations";

export type OrderActionResult =
  | { ok: true; orderId?: string; orderNumber?: number }
  | { ok: false; error: string };

async function getBranchScope(): Promise<
  { ok: true; branchId: string; employeeId: string | null } | { ok: false; error: string }
> {
  const dict = await getDict();
  const session = await requireBranch();
  if (!session.branch || !session.profile) {
    return { ok: false, error: dict.orders.unauthorized };
  }

  // Try to find employee record matching the profile name
  const supabase = await createClient();
  const { data: employee } = await supabase
    .from("employees")
    .select("id")
    .eq("branch_id", session.branch.id)
    .ilike("name", session.profile.full_name)
    .maybeSingle();

  return { ok: true, branchId: session.branch.id, employeeId: employee?.id || null };
}

function generateOrderNumber(): number {
  return Date.now() % 1_000_000_000;
}

function calculateSubtotal(items: OrderValues["items"]): number {
  return items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
}

function calculateTotal(subtotal: number, deliveryPrice: number): number {
  return subtotal + deliveryPrice;
}

async function occupyBaskets(
  supabase: Awaited<ReturnType<typeof createClient>>,
  branchId: string,
  orderItemId: string,
  basketNumbers: string[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  const dict = await getDict();

  for (const basketNumber of basketNumbers) {
    const { error } = await supabase.from("basket_occupied").insert({
      branch_id: branchId,
      basket_number: basketNumber,
      order_item_id: orderItemId,
    });

    if (error) {
      if (error.code === "23505") {
        return { ok: false, error: dict.orders.basketAlreadyOccupied.replace("{number}", basketNumber) };
      }
      return { ok: false, error: dict.orders.genericError };
    }
  }
  return { ok: true };
}

async function releaseBasketsByOrder(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orderId: string
): Promise<void> {
  const { data: items } = await supabase
    .from("order_items")
    .select("id")
    .eq("order_id", orderId);

  if (items) {
    for (const item of items) {
      await supabase.from("basket_occupied").delete().eq("order_item_id", item.id);
    }
  }
}

// ── Create ────────────────────────────────────────────────────────────────────

export async function createOrderAction(
  input: unknown
): Promise<OrderActionResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const parsed = orderSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();

  const orderNumber = generateOrderNumber();
  const subtotal = calculateSubtotal(parsed.data.items);
  const totalPrice = calculateTotal(subtotal, parsed.data.delivery_price);

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .insert({
      branch_id: scope.branchId,
      order_number: orderNumber,
      customer_id: parsed.data.customer_id,
      employee_id: scope.employeeId,
      status: parsed.data.status,
      paid: parsed.data.paid,
      payment_method: parsed.data.payment_method,
      delivery: parsed.data.delivery,
      delivery_price: parsed.data.delivery_price,
      delivery_address: parsed.data.delivery_address,
      subtotal,
      total_price: totalPrice,
    })
    .select("id")
    .single();

  if (orderError || !order) {
    console.error("Order creation error:", orderError);
    return { ok: false, error: orderError?.message || dict.orders.genericError };
  }

  // Insert order items
  for (const item of parsed.data.items) {
    const { data: orderItem, error: itemError } = await supabase
      .from("order_items")
      .insert({
        order_id: order.id,
        service_id: item.service_id,
        service_name: item.service_name,
        unit_price: item.unit_price,
        quantity: item.quantity,
        serial_number: item.serial_number,
        basket_numbers: item.basket_numbers || [],
      })
      .select("id")
      .single();

    if (itemError || !orderItem) {
      await supabase.from("orders").delete().eq("id", order.id);
      console.error("Order item creation error:", itemError);
      return { ok: false, error: itemError?.message || dict.orders.genericError };
    }

    // Occupy baskets
    if (item.basket_numbers && item.basket_numbers.length > 0) {
      const basketResult = await occupyBaskets(supabase, scope.branchId, orderItem.id, item.basket_numbers);
      if (!basketResult.ok) {
        await supabase.from("orders").delete().eq("id", order.id);
        return basketResult;
      }
    }
  }

  revalidatePath("/branch/orders");
  return { ok: true, orderId: order.id, orderNumber };
}

// ── Update ────────────────────────────────────────────────────────────────────

export async function updateOrderAction(
  input: unknown
): Promise<OrderActionResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const parsed = updateOrderSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();

  // Verify order belongs to branch
  const { data: existingOrder, error: fetchError } = await supabase
    .from("orders")
    .select("id")
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId)
    .single();

  if (fetchError || !existingOrder) {
    return { ok: false, error: dict.orders.notFound };
  }

  const subtotal = calculateSubtotal(parsed.data.items);
  const totalPrice = calculateTotal(subtotal, parsed.data.delivery_price);

  const { error: orderError } = await supabase
    .from("orders")
    .update({
      customer_id: parsed.data.customer_id,
      employee_id: scope.employeeId,
      status: parsed.data.status,
      paid: parsed.data.paid,
      payment_method: parsed.data.payment_method,
      delivery: parsed.data.delivery,
      delivery_price: parsed.data.delivery_price,
      delivery_address: parsed.data.delivery_address,
      subtotal,
      total_price: totalPrice,
      updated_at: new Date().toISOString(),
      completed_at: parsed.data.status === "completed" ? new Date().toISOString() : null,
    })
    .eq("id", parsed.data.id);

  if (orderError) {
    return { ok: false, error: dict.orders.genericError };
  }

  // Handle order items: delete existing and insert new
  await releaseBasketsByOrder(supabase, parsed.data.id);
  await supabase.from("order_items").delete().eq("order_id", parsed.data.id);

  for (const item of parsed.data.items) {
    const { data: orderItem, error: itemError } = await supabase
      .from("order_items")
      .insert({
        order_id: parsed.data.id,
        service_id: item.service_id,
        service_name: item.service_name,
        unit_price: item.unit_price,
        quantity: item.quantity,
        serial_number: item.serial_number,
        basket_numbers: item.basket_numbers || [],
      })
      .select("id")
      .single();

    if (itemError || !orderItem) {
      return { ok: false, error: dict.orders.genericError };
    }

    if (item.basket_numbers && item.basket_numbers.length > 0) {
      const basketResult = await occupyBaskets(supabase, scope.branchId, orderItem.id, item.basket_numbers);
      if (!basketResult.ok) {
        return basketResult;
      }
    }
  }

  revalidatePath("/branch/orders");
  return { ok: true, orderId: parsed.data.id };
}

// ── Get Order (for editing) ──────────────────────────────────────────────────

export async function getOrderAction(
  orderId: string
): Promise<
  | {
      ok: true;
      order: {
        id: string;
        order_number: number;
        customer_id: string | null;
        employee_id: string | null;
        status: string;
        paid: boolean;
        payment_method: string | null;
        delivery: boolean;
        delivery_price: number;
        delivery_address: string | null;
        subtotal: number;
        total_price: number;
        order_items: Array<{
          id: string;
          service_id: string;
          service_name: string;
          unit_price: number;
          quantity: number;
          serial_number: number | null;
          basket_numbers: string[] | null;
        }>;
      };
    }
  | { ok: false; error: string }
> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const supabase = await createClient();

  const { data: order, error } = await supabase
    .from("orders")
    .select(`
      *,
      order_items (
        id,
        service_id,
        service_name,
        unit_price,
        quantity,
        serial_number,
        basket_numbers
      )
    `)
    .eq("id", orderId)
    .eq("branch_id", scope.branchId)
    .single();

  if (error || !order) {
    return { ok: false, error: dict.orders.notFound };
  }

  return { ok: true, order };
}

// ── Delete Order ──────────────────────────────────────────────────────────────

export async function deleteOrderAction(
  input: unknown
): Promise<OrderActionResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const parsed = orderIdSchema().safeParse(input);

  
  if (!parsed.success) {
    return { ok: false, error: dict.orders.genericError };
  }

  const supabase = await createClient();

  const { data: order, error: fetchError } = await supabase
    .from("orders")
    .select("id")
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId)
    .single();

  if (fetchError || !order) {
    return { ok: false, error: dict.orders.notFound };
  }

  await releaseBasketsByOrder(supabase, parsed.data.id);

  const { error } = await supabase.from("orders").delete().eq("id", parsed.data.id);
  if (error) {
    return { ok: false, error: dict.orders.genericError };
  }

  revalidatePath("/branch/orders");
  return { ok: true };
}

// ── Get Branch Services (for order creation) ──────────────────────────────────

export async function getBranchServicesAction(): Promise<
  | { ok: true; services: Array<{ id: string; name: string; price: number; has_serial: boolean; serial_number: string | null }> }
  | { ok: false; error: string }
> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const supabase = await createClient();

  const { data: services, error } = await supabase
    .from("services")
    .select("id, name, price, has_serial, serial_number")
    .eq("branch_id", scope.branchId)
    .eq("is_deleted", false)
    .order("name");

  if (error) {
    return { ok: false, error: dict.orders.genericError };
  }

  return { ok: true, services: services || [] };
}

// ── Search Customers ──────────────────────────────────────────────────────────

export async function searchCustomersAction(
  query: string
): Promise<
  | { ok: true; customers: Array<{ id: string; name: string; phone: string | null }> }
  | { ok: false; error: string }
> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const supabase = await createClient();

  const { data: customers, error } = await supabase
    .from("customers")
    .select("id, name, phone")
    .eq("branch_id", scope.branchId)
    .eq("is_deleted", false)
    .or(`name.ilike.%${query}%,phone.ilike.%${query}%`)
    .limit(10);

  if (error) {
    return { ok: false, error: dict.orders.genericError };
  }

  return { ok: true, customers: customers || [] };
}

// ── Get Customer by ID ────────────────────────────────────────────────────────

export async function getCustomerByIdAction(
  customerId: string
): Promise<
  | { ok: true; customer: { id: string; name: string; phone: string | null } | null }
  | { ok: false; error: string }
> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const supabase = await createClient();

  const { data: customer, error } = await supabase
    .from("customers")
    .select("id, name, phone")
    .eq("id", customerId)
    .eq("branch_id", scope.branchId)
    .eq("is_deleted", false)
    .maybeSingle();

  if (error) {
    return { ok: false, error: dict.orders.genericError };
  }

  return { ok: true, customer };
}

// ── Check Basket Availability ─────────────────────────────────────────────────

export async function checkBasketAvailabilityAction(
  basketNumber: string
): Promise<{ ok: true; available: boolean } | { ok: false; error: string }> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("basket_occupied")
    .select("id")
    .eq("branch_id", scope.branchId)
    .eq("basket_number", basketNumber)
    .maybeSingle();

  if (error) {
    return { ok: false, error: dict.orders.genericError };
  }

  return { ok: true, available: !data };
}