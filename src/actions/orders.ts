"use server";

import { revalidatePath } from "next/cache";

import { requireBranch } from "@/lib/auth/guard";
import { assertBranchReadyForOrder } from "@/lib/attendance";
import { branchLocalDate } from "@/lib/dates";
import { getDict } from "@/lib/i18n/get-dictionary";
import type { Dict } from "@/lib/i18n/dictionaries";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  orderIdSchema,
  orderSchema,
  updateOrderSchema,
  type OrderValues,
} from "@/lib/validators/branch-operations";

export type OrderActionResult =
  | { ok: true; orderId?: string; orderNumber?: number; changed?: boolean }
  | { ok: false; error: string };

/**
 * Whenever an order mutation is executed it MUST go through the database
 * (0009/0017 SECURITY DEFINER RPCs) so the branch cash delta is computed
 * inside the same transaction from the pre-mutation row state. This helper
 * turns the known conflict errors into the localized messages the UI already
 * understands.
 */
function orderRpcErrorMessage(
  dict: Dict,
  error: { code?: string | null; message?: string | null } | null,
): string {
  const message = error?.message ?? "";

  // The RPCs raise `BASKET_OCCUPIED:<number>` (errcode 23505) when a basket is
  // already taken — the whole transaction (order + cash) rolls back.
  const basketMatch = message.match(/BASKET_OCCUPIED:\s*([^\s]+)/i);
  if (basketMatch) {
    return dict.orders.basketAlreadyOccupied.replace(
      "{number}",
      basketMatch[1],
    );
  }

  if (error?.code === "23505") {
    return dict.orders.basketAlreadyOccupied.replace("{number}", "");
  }

  return dict.orders.genericError;
}

async function getBranchScope(): Promise<
  | { ok: true; branchId: string; employeeId: string | null; userId: string }
  | { ok: false; error: string }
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
    userId: session.user.id,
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
  },
): Promise<
  { ok: true; customerId: string | null } | { ok: false; error: string }
> {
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

// ── Create ────────────────────────────────────────────────────────────────────

export async function createOrderAction(
  input: unknown,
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

  const customer = await resolveCustomerId(
    supabase,
    scope.branchId,
    parsed.data,
  );
  if (!customer.ok) return customer;

  // Atomically claim the next order number for this branch. The RPC upserts a
  // per-branch counter (row-lock + increment) so concurrent requests from the
  // same branch can never receive the same number. The orders
  // (branch_id, order_number) unique constraint is a final backstop.
  const { data: orderNumber, error: numberError } = await supabase.rpc(
    "next_branch_order_number",
    { p_branch_id: scope.branchId },
  );

  if (numberError || !orderNumber) {
    console.error("Order number RPC error:", numberError);
    return { ok: false, error: dict.orders.genericError };
  }

  const subtotal = calculateSubtotal(parsed.data.items);
  const totalPrice = calculateTotal(subtotal, parsed.data.delivery_price);

  // Start transaction-like operations
  // 1. Insert order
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
      delivery_address: parsed.data.delivery_address ?? null,
      subtotal,
      total_price: totalPrice,
    })
    .select("id")
    .single();

  if (orderError || !order) {
    console.error("Order creation error:", orderError);
    return { ok: false, error: dict.orders.genericError };
  }

  // 2. Insert order items
  const orderItems = parsed.data.items.map((item) => ({
    order_id: order.id,
    service_id: item.service_id,
    service_name: item.service_name,
    unit_price: item.unit_price,
    quantity: item.quantity,
    serial_number: item.serial_number,
    basket_numbers: item.basket_numbers || [],
  }));

  const { error: itemsError } = await supabase
    .from("order_items")
    .insert(orderItems);

  if (itemsError) {
    await supabase.from("orders").delete().eq("id", order.id);
    return { ok: false, error: dict.orders.genericError };
  }

  // 3. Occupy baskets
  for (const item of parsed.data.items) {
    if (item.basket_numbers && item.basket_numbers.length > 0) {
      for (const basket of item.basket_numbers) {
        // Check if basket is already occupied
        const { data: occupied } = await supabase
          .from("basket_occupied")
          .select("id")
          .eq("branch_id", scope.branchId)
          .eq("basket_number", basket)
          .maybeSingle();

        if (occupied) {
          await supabase.from("orders").delete().eq("id", order.id);
          await supabase.from("order_items").delete().eq("order_id", order.id);
          return {
            ok: false,
            error: dict.orders.basketAlreadyOccupied.replace(
              "{number}",
              basket,
            ),
          };
        }
      }
    }
  }

  // Occupy baskets for all items
  const basketInserts = [];
  for (const item of parsed.data.items) {
    if (item.basket_numbers && item.basket_numbers.length > 0) {
      const { data: orderItems } = await supabase
        .from("order_items")
        .select("id")
        .eq("order_id", order.id)
        .eq("service_id", item.service_id);

      if (orderItems) {
        for (
          let i = 0;
          i < Math.min(item.basket_numbers.length, orderItems.length);
          i++
        ) {
          basketInserts.push({
            branch_id: scope.branchId,
            basket_number: item.basket_numbers[i],
            order_item_id: orderItems[i].id,
          });
        }
      }
    }
  }

  if (basketInserts.length > 0) {
    const { error: basketError } = await supabase
      .from("basket_occupied")
      .insert(basketInserts);

    if (basketError) {
      await supabase.from("orders").delete().eq("id", order.id);
      await supabase.from("order_items").delete().eq("order_id", order.id);
      return { ok: false, error: dict.orders.genericError };
    }
  }



  // Update service serial numbers for services that have serial numbers
    // Increase serial_number by 1 for each service used in this order
  const serviceIdsWithSerial = new Set(
    parsed.data.items
      .filter((item) => item.serial_number != null)
      .map((item) => item.service_id),
  );

  for (const serviceId of serviceIdsWithSerial) {
    const { data: service, error: fetchError } = await supabase
      .from("services")
      .select("serial_number")
      .eq("id", serviceId)
      .eq("branch_id", scope.branchId)
      .single();

    console.log("service", service)

    if (fetchError || !service) {
      console.error("Failed to fetch service serial number:", fetchError);
      continue;
    }

    const nextSerial = (Number(service.serial_number) || 0) + 1;

    const { error: serialError } = await supabase
      .from("services")
      .update({ serial_number : nextSerial.toString() })
      .eq("id", serviceId)
      .eq("branch_id", scope.branchId);


    
    if (serialError) {
      console.error("Failed to update service serial number:", serialError);
    }
  }

  // 4. Handle cash if order is paid
  if (parsed.data.paid) {
    // Update branch_cash table (using service client to bypass RLS)
    const { data: branch, error: fetchError } = await supabase
      .from("branches")
      .select("cash_balance")
      .eq("id", scope.branchId)
      .single();

    if (fetchError) throw fetchError;

    const service = createServiceClient();
    const { error: cashError } = await service
      .from("branches")
      .update({
        cash_balance: Number(branch.cash_balance) + totalPrice,
      })
      .eq("id", scope.branchId);

    if (cashError) {
      console.error("Cash update error:", cashError);
      // Rollback order creation
      await supabase.from("orders").delete().eq("id", order.id);
      await supabase.from("order_items").delete().eq("order_id", order.id);
      return { ok: false, error: dict.orders.genericError };
    }

    // Log cash movement
  }

  revalidatePath("/branch/orders");
  revalidatePath("/");
  return { ok: true, orderId: order.id, orderNumber };
}

// ── Update ────────────────────────────────────────────────────────────────────

export async function updateOrderAction(
  input: unknown,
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
  const service = createServiceClient();

  // Verify the order exists in this branch (RLS already hides soft-deleted ones).
  // Fetch old state for cash delta calculation
  const { data: existingOrder, error: fetchError } = await supabase
    .from("orders")
    .select("id, paid, total_price")
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId)
    .single();

  if (fetchError || !existingOrder) {
    return { ok: false, error: dict.orders.notFound };
  }

  const oldPaid = existingOrder.paid;
  const oldTotal = Number(existingOrder.total_price);
  const oldContribution = oldPaid ? oldTotal : 0;

  const subtotal = calculateSubtotal(parsed.data.items);
  const totalPrice = calculateTotal(subtotal, parsed.data.delivery_price);
  const newContribution = parsed.data.paid ? totalPrice : 0;

  const customer = await resolveCustomerId(
    supabase,
    scope.branchId,
    parsed.data,
  );
  if (!customer.ok) return customer;

  // Update order (use service client to bypass RLS)
  const { error: orderError } = await service
    .from("orders")
    .update({
      customer_id: customer.customerId,
      employee_id: scope.employeeId,
      status: parsed.data.status,
      paid: parsed.data.paid,
      payment_method: parsed.data.payment_method,
      delivery: parsed.data.delivery,
      delivery_price: parsed.data.delivery_price,
      delivery_address: parsed.data.delivery_address ?? null,
      subtotal,
      total_price: totalPrice,
      completed_at:
        parsed.data.status === "completed" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id);

  if (orderError) {
    return { ok: false, error: dict.orders.genericError };
  }

  // Update order items
  await supabase.from("order_items").delete().eq("order_id", parsed.data.id);

  const orderItems = parsed.data.items.map((item) => ({
    order_id: parsed.data.id,
    service_id: item.service_id,
    service_name: item.service_name,
    unit_price: item.unit_price,
    quantity: item.quantity,
    serial_number: item.serial_number,
    basket_numbers: item.basket_numbers || [],
  }));

  const { error: itemsError } = await supabase
    .from("order_items")
    .insert(orderItems);

  if (itemsError) {
    return { ok: false, error: dict.orders.genericError };
  }

  // Handle baskets
  await supabase
    .from("basket_occupied")
    .delete()
    .eq("order_item_id", parsed.data.id);

  const basketInserts = [];
  for (const item of parsed.data.items) {
    if (item.basket_numbers && item.basket_numbers.length > 0) {
      const { data: orderItems } = await supabase
        .from("order_items")
        .select("id")
        .eq("order_id", parsed.data.id)
        .eq("service_id", item.service_id);

      if (orderItems) {
        for (
          let i = 0;
          i < Math.min(item.basket_numbers.length, orderItems.length);
          i++
        ) {
          basketInserts.push({
            branch_id: scope.branchId,
            basket_number: item.basket_numbers[i],
            order_item_id: orderItems[i].id,
          });
        }
      }
    }
  }

  if (basketInserts.length > 0) {
    const { error: basketError } = await supabase
      .from("basket_occupied")
      .insert(basketInserts);

    if (basketError) {
      return { ok: false, error: dict.orders.genericError };
    }
  }

  // Update service serial numbers for services that have serial numbers
 

  // Handle cash delta
  // Handle cash delta
  const cashDelta = newContribution - oldContribution;

  if (cashDelta !== 0) {
    // Fetch current balance so we can increment rather than overwrite
    const { data: branch, error: branchFetchError } = await service
      .from("branches")
      .select("cash_balance")
      .eq("id", scope.branchId)
      .single();

    if (branchFetchError || !branch) {
      return { ok: false, error: dict.orders.genericError };
    }

    const newCashBalance = Number(branch.cash_balance) + cashDelta;

    // Update branches table (using service client to bypass RLS)
    const { error: cashError } = await service
      .from("branches")
      .update({ cash_balance: newCashBalance })
      .eq("id", scope.branchId);

    if (cashError) {
      console.error("Cash update error:", cashError);
      return { ok: false, error: dict.orders.genericError };
    }

    // Determine note for cash log
    let note = "Order cash sync";
    if (!oldPaid && parsed.data.paid) note = "Order marked as paid";
    else if (oldPaid && !parsed.data.paid) note = "Order payment reversed";
    else if (oldPaid && parsed.data.paid && totalPrice > oldTotal)
      note = "Order total increased";
    else if (oldPaid && parsed.data.paid && totalPrice < oldTotal)
      note = "Order total decreased";

    // Log cash movement
  }

  revalidatePath("/branch/orders");
  revalidatePath("/");
  return { ok: true, orderId: parsed.data.id };
}

// ── Get Order Notification Data (after creation, before sending an SMS/WhatsApp) ──
// Returns the freshly-created order together with its customer so the
// notification message reflects the actual saved values.

export async function getOrderNotificationAction(orderId: string): Promise<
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
    .select(
      `
      order_number,
      total_price,
      paid,
      customers (name, phone)
    `,
    )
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

export async function getOrderAction(orderId: string): Promise<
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
    .select(
      `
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
    `,
    )
    .eq("id", orderId)
    .eq("branch_id", scope.branchId)
    .single();

  if (error || !order) {
    return { ok: false, error: dict.orders.notFound };
  }

  return { ok: true, order };
}

// ── Delete Order (SOFT delete — archives the order and reverses cash if paid) ──

export async function deleteOrderAction(
  input: unknown,
): Promise<OrderActionResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const parsed = orderIdSchema().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.orders.genericError };
  }

  const supabase = await createClient();
  const service = createServiceClient();

  const { data: order, error: fetchError } = await supabase
    .from("orders")
    .select("id, paid, total_price")
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId)
    .single();

  if (fetchError || !order) {
    return { ok: false, error: dict.orders.notFound };
  }

  // If paid, reverse the cash
  if (order.paid) {
    const totalPrice = Number(order.total_price);

    // Update branch_cash table (decrement)
    const { error: cashError } = await (supabase as any)
      .from("branch_cash")
      .update({ balance: -totalPrice, updated_at: new Date().toISOString() })
      .eq("branch_id", scope.branchId);

    if (cashError) {
      console.error("Cash update error:", cashError);
      return { ok: false, error: dict.orders.genericError };
    }

    // Log cash reversal
    const { error: logError } = await supabase.from("branch_cash_log").insert({
      branch_id: scope.branchId,
      amount: -totalPrice,
      note: "Order deleted (cash reversed)",
      created_by: scope.userId,
      order_id: order.id,
    });

    if (logError) {
      console.error("Cash log error:", logError);
    }
  }

  // Release baskets
  await supabase.from("basket_occupied").delete().eq("order_item_id", order.id);

  // Soft delete the order (use service client to bypass RLS)
  const { error } = await service
    .from("orders")
    .update({
      deleted_at: new Date().toISOString(),
      deleted_by: scope.userId,
    })
    .eq("id", parsed.data.id);

  if (error) {
    console.error("Order soft-delete error:", error);
    return { ok: false, error: dict.orders.genericError };
  }

  revalidatePath("/branch/orders");
  revalidatePath("/");
  return { ok: true };
}

// ── Mark Order Finished ───────────────────────────────────────────────────────

export async function markOrderFinishedAction(
  input: unknown,
): Promise<OrderActionResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const parsed = orderIdSchema().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.orders.genericError };
  }

  const supabase = await createClient();
  const service = createServiceClient();

  const { data: order, error: fetchError } = await supabase
    .from("orders")
    .select("id, paid, total_price")
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId)
    .single();

  if (fetchError || !order) {
    return { ok: false, error: dict.orders.notFound };
  }

  // If not paid, pay it first (deposit cash)
  if (!order.paid) {
    const totalPrice = Number(order.total_price);

    // Update branch_cash table (using service client to bypass RLS)
    const { data: branch, error: fetchError } = await supabase
      .from("branches")
      .select("cash_balance")
      .eq("id", scope.branchId)
      .single();

    if (fetchError) throw fetchError;

    const service = createServiceClient();
    const { error: cashError } = await service
      .from("branches")
      .update({
        cash_balance: Number(branch.cash_balance) + totalPrice,
      })
      .eq("id", scope.branchId);

    if (cashError) {
      console.error("Cash update error:", cashError);
      // Rollback order creation
      await supabase.from("orders").delete().eq("id", order.id);
      await supabase.from("order_items").delete().eq("order_id", order.id);
      return { ok: false, error: dict.orders.genericError };
    }
    // Mark order as paid (use service client to bypass RLS)
    const { error: paidError } = await service
      .from("orders")
      .update({ paid: true, updated_at: new Date().toISOString() })
      .eq("id", order.id);

    if (paidError) {
      return { ok: false, error: dict.orders.genericError };
    }
  }

  // Mark order as completed (use service client to bypass RLS)
  const { error } = await service
    .from("orders")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id);

  if (error) {
    console.error("Finish order error:", error);
    return { ok: false, error: dict.orders.genericError };
  }

  revalidatePath("/branch/orders");
  revalidatePath("/");
  return { ok: true };
}

// ── Mark Order Paid (quick payment action from the orders list) ──────────────

export async function markOrderPaidAction(
  input: unknown,
): Promise<OrderActionResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const parsed = orderIdSchema().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.orders.genericError };
  }

  const supabase = await createClient();
  const service = createServiceClient();

  const { data: order, error: fetchError } = await supabase
    .from("orders")
    .select("id, paid, total_price")
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId)
    .single();

  if (fetchError || !order) {
    return { ok: false, error: dict.orders.notFound };
  }

  if (order.paid) {
    return { ok: true, changed: false };
  }

  const totalPrice = Number(order.total_price);

  // Update branch_cash table (increment)
  const { error: cashError } = await (supabase as any)
    .from("branch_cash")
    .update({ balance: totalPrice, updated_at: new Date().toISOString() })
    .eq("branch_id", scope.branchId);

  if (cashError) {
    console.error("Cash update error:", cashError);
    return { ok: false, error: dict.orders.genericError };
  }

  // Log cash movement
  const { error: logError } = await supabase.from("branch_cash_log").insert({
    branch_id: scope.branchId,
    amount: totalPrice,
    note: "Order marked as paid",
    created_by: scope.userId,
    order_id: order.id,
  });

  if (logError) {
    console.error("Cash log error:", logError);
  }

  // Mark order as paid (use service client to bypass RLS)
  const { error } = await service
    .from("orders")
    .update({ paid: true, updated_at: new Date().toISOString() })
    .eq("id", order.id);

  if (error) {
    console.error("Mark order paid error:", error);
    return { ok: false, error: dict.orders.genericError };
  }

  revalidatePath("/branch/orders");
  revalidatePath("/");
  return { ok: true, changed: true };
}

// ── Warn Customer (storage fee warning, INFORMATIONAL only) ──────────────────
// Records that the customer was warned about the order being old.
// This does NOT change prices, totals, payment info or branch cash.

export async function warnCustomerAction(
  input: unknown,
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
  | {
      ok: true;
      services: Array<{
        id: string;
        name: string;
        price: number;
        has_serial: boolean;
        serial_number: string | null;
      }>;
    }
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

export async function searchCustomersAction(query: string): Promise<
  | {
      ok: true;
      customers: Array<{ id: string; name: string; phone: string | null }>;
    }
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

export async function getCustomerByIdAction(customerId: string): Promise<
  | {
      ok: true;
      customer: { id: string; name: string; phone: string | null } | null;
    }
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
  basketNumber: string,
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
