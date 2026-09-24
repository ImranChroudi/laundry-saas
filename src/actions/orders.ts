"use server";

import { revalidatePath } from "next/cache";

import { requireBranch } from "@/lib/auth/guard";
import { assertBranchReadyForOrder } from "@/lib/attendance";
import { branchLocalDate } from "@/lib/dates";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import {
  orderIdSchema,
  orderSchema,
  updateOrderSchema,
  type OrderValues,
} from "@/lib/validators/branch-operations";

export type OrderActionResult =
  | { ok: true; orderId?: string; orderNumber?: number; changed?: boolean }
  | { ok: false; error: string };

async function getBranchScope(): Promise<
  { ok: true; branchId: string; employeeId: string | null } | { ok: false; error: string }
> {
  const dict = await getDict();
  const session = await requireBranch();
  if (!session.branch) {
    return { ok: false, error: dict.orders.unauthorized };
  }

  // The order is attributed to the employee currently present at this branch
  // (their attendance row for the branch's local date has no logout yet).
  const supabase = await createClient();
  const { data: present } = await supabase
    .from("attendance")
    .select("employee_id")
    .eq("branch_id", session.branch.id)
    .eq("date", branchLocalDate(session.branch.timezone ?? "UTC"))
    .is("last_logout", null)
    .order("first_login", { ascending: true })
    .limit(1)
    .maybeSingle();

  return {
    ok: true,
    branchId: session.branch.id,
    employeeId: present?.employee_id || null,
  };
}

function calculateSubtotal(items: OrderValues["items"]): number {
  return items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
}

function calculateTotal(subtotal: number, deliveryPrice: number): number {
  return subtotal + deliveryPrice;
}

/**
 * Resolve the customer for an order.
 * - If a customer_id is provided, it is used as-is.
 * - Otherwise match by name + phone within the branch. When no match exists,
 *   a new customer row is created (auto-register walk-in customers).
 */
async function resolveCustomerId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  branchId: string,
  input: {
    customer_id?: string | null;
    customer_name?: string | null;
    customer_phone?: string | null;
  }
): Promise<{ ok: true; customerId: string | null } | { ok: false; error: string }> {
  const dict = await getDict();

  if (input.customer_id) {
    return { ok: true, customerId: input.customer_id };
  }

  const name = input.customer_name?.trim();
  const phone = input.customer_phone?.trim() ?? null;
  if (!name) {
    return { ok: true, customerId: null };
  }

  // Look for an existing (non-deleted) customer with the same name + phone.
  if (phone) {
    const { data: match } = await supabase
      .from("customers")
      .select("id")
      .eq("branch_id", branchId)
      .eq("is_deleted", false)
      .eq("name", name)
      .eq("phone", phone)
      .maybeSingle();
    if (match) return { ok: true, customerId: match.id };
  } else {
    const { data: match } = await supabase
      .from("customers")
      .select("id")
      .eq("branch_id", branchId)
      .eq("is_deleted", false)
      .eq("name", name)
      .is("phone", null)
      .maybeSingle();
    if (match) return { ok: true, customerId: match.id };
  }

  // No match → create the customer.
  const { data: created, error } = await supabase
    .from("customers")
    .insert({ branch_id: branchId, name, phone })
    .select("id")
    .single();

  if (error || !created) {
    console.error("Customer auto-create error:", error);
    return { ok: false, error: dict.orders.genericError };
  }

  return { ok: true, customerId: created.id };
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

  const ready = await assertBranchReadyForOrder(scope.branchId);
  if (!ready.ok) {
    if (ready.reason === "NO_EMPLOYEE_PRESENT") {
      return { ok: false, error: dict.orders.noEmployeeRegistered };
    }
    return { ok: false, error: dict.orders.genericError };
  }

  if (!scope.employeeId) {
    return { ok: false, error: dict.orders.noEmployeeRegistered };
  }

  const parsed = orderSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();

  const customer = await resolveCustomerId(supabase, scope.branchId, parsed.data);
  if (!customer.ok) return customer;

  // Atomically claim the next order number for this branch. The RPC upserts a
  // per-branch counter (row-lock + increment) so concurrent requests from the
  // same branch can never receive the same number. The orders
  // (branch_id, order_number) unique constraint is a final backstop.
  const { data: orderNumber, error: numberError } = await supabase.rpc(
    "next_branch_order_number",
    { p_branch_id: scope.branchId }
  );

  if (numberError || !orderNumber) {
    console.error("Order number RPC error:", numberError);
    return { ok: false, error: dict.orders.genericError };
  }

  const subtotal = calculateSubtotal(parsed.data.items);
  const totalPrice = calculateTotal(subtotal, parsed.data.delivery_price);

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .insert({
      branch_id: scope.branchId,
      order_number: orderNumber,
      customer_id: customer.customerId,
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

  if (!scope.employeeId) {
    return { ok: false, error: dict.orders.noEmployeeRegistered };
  }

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

  const customer = await resolveCustomerId(supabase, scope.branchId, parsed.data);
  if (!customer.ok) return customer;

  const { error: orderError } = await supabase
    .from("orders")
    .update({
      customer_id: customer.customerId,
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

// ── Get Order Notification Data (after creation, before sending an SMS/WhatsApp) ──
// Returns the freshly-created order together with its customer so the
// notification message reflects the actual saved values.

export async function getOrderNotificationAction(
  orderId: string
): Promise<
  | {
      ok: true;
      order: {
        order_number: number;
        total_price: number;
        paid: boolean;
        customer_name: string | null;
        customer_phone: string | null;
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
      order_number,
      total_price,
      paid,
      customers (name, phone)
    `)
    .eq("id", orderId)
    .eq("branch_id", scope.branchId)
    .single();

  if (error || !order) {
    return { ok: false, error: dict.orders.notFound };
  }

  return {
    ok: true,
    order: {
      order_number: order.order_number,
      total_price: order.total_price,
      paid: order.paid,
      customer_name: order.customers?.name ?? null,
      customer_phone: order.customers?.phone ?? null,
    },
  };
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

// ── Mark Order Finished ───────────────────────────────────────────────────────

export async function markOrderFinishedAction(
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

  const { error } = await supabase
    .from("orders")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, error: dict.orders.genericError };
  }

  revalidatePath("/branch/orders");
  return { ok: true };
}

// ── Mark Order Paid (quick payment action from the orders list) ──────────────

export async function markOrderPaidAction(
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
    .select("id, paid")
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId)
    .single();

  if (fetchError || !order) {
    return { ok: false, error: dict.orders.notFound };
  }

  if (order.paid) {
    return { ok: true, changed: false };
  }

  const { error } = await supabase
    .from("orders")
    .update({
      paid: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, error: dict.orders.genericError };
  }

  revalidatePath("/branch/orders");
  return { ok: true, changed: true };
}

// ── Warn Customer (storage fee warning, INFORMATIONAL only) ──────────────────
// Records that the customer was warned about the order being old.
// This does NOT change prices, totals, payment info or branch cash.

export async function warnCustomerAction(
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
    .select("id, created_at, customer_warned_at")
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId)
    .single();

  if (fetchError || !order) {
    return { ok: false, error: dict.orders.notFound };
  }

  const { error } = await supabase
    .from("orders")
    .update({
      customer_warned_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, error: dict.orders.warnRecordFailed };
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