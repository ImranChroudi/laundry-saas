"use server";

import { z } from "zod";

import { revalidatePath } from "next/cache";

import { requireBranch } from "@/lib/auth/guard";
import { assertBranchReadyForOrder } from "@/lib/attendance";
import { adjustBranchCash } from "@/lib/cash";
import { branchLocalDate } from "@/lib/dates";
import { getDict } from "@/lib/i18n/get-dictionary";
import { findCustomerMatchByPhone, normalizeMoroccanPhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  orderIdSchema,
  orderSchema,
  updateOrderSchema,
  type OrderValues,
} from "@/lib/validators/branch-operations";

export type OrderActionResult =
  | {
      ok: true;
      orderId?: string;
      orderNumber?: number;
      customerNumber?: number;
      changed?: boolean;
    }
  | { ok: false; error: string };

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
 * Resolve the customer for an order (customer must belong to THIS branch).
 * - If a customer_id is provided, it is used as-is.
 * - If a customer_number is provided, it is looked up by number; when the
 *   number is unknown the call FAILS (unknown numbers are NEVER auto-created —
 *   a wrong Customer ID must not silently create a new customer).
 * - Otherwise the phone (normalized to +212XXXXXX) is used to find an existing
 *   customer of the branch — duplicates are returned, not re-created.
 * - Only when nothing matched do we auto-register a new walk-in customer.
 */
async function resolveCustomerId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  branchId: string,
  input: {
    customer_id?: string | null;
    customer_number?: number | null;
    customer_name?: string | null;
    customer_phone?: string | null;
  },
): Promise<
  | {
      ok: true;
      customerId: string | null;
      customerNumber?: number | null;
    }
  | { ok: false; error: string }
> {
  const dict = await getDict();

  if (input.customer_id) {
    return { ok: true, customerId: input.customer_id };
  }

  if (input.customer_number) {
    const number = Number(input.customer_number);
    if (!Number.isInteger(number) || number < 1) {
      return { ok: false, error: dict.orders.customerNotFoundByNumber };
    }
    const { data: byNumber } = await supabase
      .from("customers")
      .select("id, customer_number")
      .eq("branch_id", branchId)
      .eq("customer_number", number)
      .eq("is_deleted", false)
      .maybeSingle();
    if (!byNumber) {
      return { ok: false, error: dict.orders.customerNotFoundByNumber };
    }
    return {
      ok: true,
      customerId: byNumber.id,
      customerNumber: byNumber.customer_number,
    };
  }

  const name = input.customer_name?.trim() ?? "";
  const rawPhone = input.customer_phone?.trim() ?? null;
  if (!name && !rawPhone) {
    return { ok: true, customerId: null };
  }

  const phone = rawPhone ? normalizeMoroccanPhone(rawPhone) ?? rawPhone : null;

  // Prevent duplicates: the same (normalized) phone belongs to one customer.
  if (phone) {
    const { data: candidates } = await supabase
      .from("customers")
      .select("id, customer_number, phone")
      .eq("branch_id", branchId)
      .eq("is_deleted", false)
      .not("phone", "is", null);
    const existing = findCustomerMatchByPhone(candidates ?? [], phone);
    if (existing) {
      return {
        ok: true,
        customerId: existing.id,
        customerNumber: existing.customer_number,
      };
    }
  }

  // Creating a customer requires a name.
  if (!name) {
    return { ok: false, error: dict.orders.validation.customerRequired };
  }

  // No match → create the customer (customer_number is issued by the DB).
  const { data: created, error } = await supabase
    .from("customers")
    .insert({ branch_id: branchId, name, phone })
    .select("id, customer_number")
    .single();

  if (error || !created) {
    console.error("Customer auto-create error:", error);
    return { ok: false, error: dict.orders.genericError };
  }

  return {
    ok: true,
    customerId: created.id,
    customerNumber: created.customer_number,
  };
}

/**
 * Persist the name/phone typed on the order form onto the attached customer.
 *
 * Orders only store `customer_id`, so edits made in the order form would
 * otherwise be discarded. Callers pass an explicit `customer_id`, so merely
 * typing a name that happens to share an existing phone never renames someone.
 */
async function syncCustomerDetails(
  supabase: Awaited<ReturnType<typeof createClient>>,
  branchId: string,
  customerId: string,
  input: { customer_name?: string | null; customer_phone?: string | null },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const dict = await getDict();
  const name = input.customer_name?.trim() ?? "";
  const rawPhone = input.customer_phone?.trim() ?? "";
  if (!name && !rawPhone) return { ok: true };

  const { data: current } = await supabase
    .from("customers")
    .select("id, customer_number, name, phone")
    .eq("id", customerId)
    .eq("branch_id", branchId)
    .maybeSingle();
  if (!current) return { ok: true };

  const nextName = name || current.name;
  const nextPhone = rawPhone
    ? (normalizeMoroccanPhone(rawPhone) ?? rawPhone)
    : current.phone;

  if (nextName === current.name && nextPhone === current.phone) {
    return { ok: true };
  }

  // One phone belongs to one customer per branch.
  if (nextPhone && nextPhone !== current.phone) {
    const { data: candidates } = await supabase
      .from("customers")
      .select("id, customer_number, phone")
      .eq("branch_id", branchId)
      .eq("is_deleted", false)
      .not("phone", "is", null);
    const duplicate = findCustomerMatchByPhone(candidates ?? [], nextPhone);
    if (duplicate && duplicate.id !== current.id) {
      return {
        ok: false,
        error: dict.customers.duplicateByPhone.replace(
          "{number}",
          String(duplicate.customer_number),
        ),
      };
    }
  }

  const { error } = await supabase
    .from("customers")
    .update({
      name: nextName,
      phone: nextPhone,
      updated_at: new Date().toISOString(),
    })
    .eq("id", current.id)
    .eq("branch_id", branchId);

  if (error) {
    console.error("Customer detail sync error:", error);
    return { ok: false, error: dict.orders.genericError };
  }
  return { ok: true };
}

// ── List (server-side filtering + pagination) ────────────────────────────────

export type OrderListItem = {
  id: string;
  order_number: number;
  customer_id: string | null;
  status: string;
  paid: boolean;
  payment_method: string | null;
  subtotal: number;
  total_price: number;
  delivery: boolean;
  delivery_price: number;
  delivery_address: string | null;
  pickup_address: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
  pickup_at: string | null;
  source: string;
  customer_note: string | null;
  created_at: string;
  updated_at: string | null;
  completed_at: string | null;
  customer_warned_at: string | null;
  customers: {
    name: string;
    phone: string | null;
    customer_number: number;
  } | null;
  employees: { name: string } | null;
  order_items: Array<{
    id: string;
    service_name: string;
    unit_price: number;
    quantity: number;
    serial_number: number | null;
    basket_numbers: string[] | null;
  }> | null;
  is_old: boolean;
  days_old: number;
  is_late: boolean;
};

export type OrdersFilters = {
  search?: string; // customer name, phone OR customer number
  orderNumber?: string;
  basket?: string;
  serial?: string;
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
  oldOnly?: boolean;
  deliveryOnly?: boolean;
  lateOnly?: boolean;
  page?: number;
};

export type OrdersListResult =
  | {
      ok: true;
      orders: OrderListItem[];
      total: number;
      page: number;
      totalPages: number;
    }
  | { ok: false; error: string };

const ORDERS_PAGE_SIZE = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

// Strip characters that would break PostgREST's .or() / ilike syntax.
function sanitizeSearch(value: string): string {
  return value.replace(/[,()%*\\]/g, " ").trim();
}

function emptyPage(page = 1): OrdersListResult {
  return { ok: true, orders: [], total: 0, page, totalPages: 1 };
}

export async function listOrdersAction(
  filters: OrdersFilters = {},
): Promise<OrdersListResult> {
  const dict = await getDict();
  const session = await requireBranch();
  if (!session.branch) {
    return { ok: false, error: dict.orders.unauthorized };
  }
  const branchId = session.branch.id;
  const supabase = await createClient();

  const page = Math.max(1, Math.floor(Number(filters.page) || 1));
  const from = (page - 1) * ORDERS_PAGE_SIZE;
  const to = from + ORDERS_PAGE_SIZE - 1;

  // ── 1. Customer search: name / phone / customer number (one input) ──
  let customerIds: string[] | null = null;
  const search = sanitizeSearch(filters.search ?? "");
  if (search) {
    const conditions = [`name.ilike.%${search}%`, `phone.ilike.%${search}%`];
    // customer_number is an integer, so it can only be matched exactly.
    const asNumber = search.replace(/^#/, "");
    if (/^\d+$/.test(asNumber)) {
      conditions.push(`customer_number.eq.${Number(asNumber)}`);
    }

    const { data: matches, error } = await supabase
      .from("customers")
      .select("id")
      .eq("branch_id", branchId)
      .eq("is_deleted", false)
      .or(conditions.join(","))
      .limit(200);

    if (error) return { ok: false, error: dict.orders.genericError };
    customerIds = (matches ?? []).map((c) => c.id);
    if (customerIds.length === 0) return emptyPage(page);
  }

  // ── 2. Basket / serial search (both live on order_items) ──
  let itemOrderIds: string[] | null = null;
  const basket = (filters.basket ?? "").trim();
  const serial = (filters.serial ?? "").trim();
  if (basket || serial) {
    let itemsQuery = supabase.from("order_items").select("order_id");
    if (basket) itemsQuery = itemsQuery.contains("basket_numbers", [basket]);
    if (serial) {
      if (!/^\d+$/.test(serial)) return emptyPage(page);
      itemsQuery = itemsQuery.eq("serial_number", Number(serial));
    }
    const { data: items, error } = await itemsQuery.limit(500);
    if (error) return { ok: false, error: dict.orders.genericError };
    itemOrderIds = [...new Set((items ?? []).map((i) => i.order_id))];
    if (itemOrderIds.length === 0) return emptyPage(page);
  }

  // ── 3. Main query ──
  let query = supabase
    .from("orders")
    .select(
      `
      *,
      customers (name, phone, customer_number),
      employees (name),
      order_items (
        id, service_name, unit_price, quantity, serial_number, basket_numbers
      )
    `,
      { count: "exact" },
    )
    .eq("branch_id", branchId)
    .eq("is_deleted", false)
    .neq("status", "completed")
    .neq("status", "cancelled");

  if (customerIds) query = query.in("customer_id", customerIds);
  if (itemOrderIds) query = query.in("id", itemOrderIds);

  const orderNumber = (filters.orderNumber ?? "").trim();
  if (orderNumber) {
    if (!/^\d+$/.test(orderNumber)) return emptyPage(page);
    query = query.eq("order_number", Number(orderNumber));
  }

  if (filters.dateFrom) {
    query = query.gte("created_at", `${filters.dateFrom}T00:00:00`);
  }
  if (filters.dateTo) {
    query = query.lte("created_at", `${filters.dateTo}T23:59:59.999`);
  }
  if (filters.oldOnly) {
    query = query.lt(
      "created_at",
      new Date(Date.now() - 30 * DAY_MS).toISOString(),
    );
  }
  if (filters.deliveryOnly) {
    query = query.eq("delivery", true);
  }
  if (filters.lateOnly) {
    // Active orders (completed/cancelled are already excluded above) whose
    // scheduled pickup time has already passed.
    query = query
      .not("pickup_at", "is", null)
      .lt("pickup_at", new Date().toISOString());
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    // Requested page is past the end (e.g. the last order of the last page was
    // just finished) -> fall back to the previous page.
    if (error.code === "PGRST103" && page > 1) {
      return listOrdersAction({ ...filters, page: page - 1 });
    }
    console.error("List orders error:", error);
    return { ok: false, error: dict.orders.genericError };
  }

  const now = Date.now();
  const orders = (
    (data ?? []) as unknown as Omit<
      OrderListItem,
      "is_old" | "days_old" | "is_late"
    >[]
  ).map((order) => {
    const age = now - new Date(order.created_at).getTime();
    return {
      ...order,
      is_old: age > 30 * DAY_MS,
      days_old: Math.max(1, Math.floor(age / DAY_MS)),
      is_late:
        !!order.pickup_at && new Date(order.pickup_at).getTime() < now,
    };
  });

  const total = count ?? 0;
  return {
    ok: true,
    orders,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / ORDERS_PAGE_SIZE)),
  };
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

  // Apply name/phone edits made to a customer picked in the form.
  if (customer.customerId && parsed.data.customer_id) {
    const synced = await syncCustomerDetails(
      supabase,
      scope.branchId,
      customer.customerId,
      parsed.data,
    );
    if (!synced.ok) return synced;
  }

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
      paid_at: parsed.data.paid ? new Date().toISOString() : null,
      payment_method: parsed.data.payment_method,
      delivery: parsed.data.delivery,
      delivery_price: parsed.data.delivery_price,
      delivery_address: parsed.data.delivery_address ?? null,
      // Only send the column when a date is set: keeps orders working even
      // before migration 0032 has been applied.
      ...(parsed.data.pickup_at ? { pickup_at: parsed.data.pickup_at } : {}),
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

    if (fetchError || !service) {
      console.error("Failed to fetch service serial number:", fetchError);
      continue;
    }

    const nextSerial = (Number(service.serial_number) || 0) + 1;

    const { error: serialError } = await supabase
      .from("services")
      .update({ serial_number: nextSerial.toString() })
      .eq("id", serviceId)
      .eq("branch_id", scope.branchId);

    if (serialError) {
      console.error("Failed to update service serial number:", serialError);
    }
  }

  // 4. Handle cash if order is paid
  if (parsed.data.paid) {
    const service = createServiceClient();
    // Credit the branch's canonical cash balance (optimistic, atomic).
    const cash = await adjustBranchCash(service, scope.branchId, totalPrice);
    if (!cash.ok) {
      console.error("Cash update failed for order", order.id, cash.error);
      // Rollback order creation
      await supabase.from("orders").delete().eq("id", order.id);
      await supabase.from("order_items").delete().eq("order_id", order.id);
      return { ok: false, error: dict.orders.genericError };
    }
  }

  revalidatePath("/branch/orders");
  revalidatePath("/branch/customers");
  revalidatePath("/");
  return {
    ok: true,
    orderId: order.id,
    orderNumber,
    customerNumber: customer.customerNumber ?? undefined,
  };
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

  // Editing a client's name/phone from the order form must persist on the
  // customer record itself: the order only stores customer_id, so without
  // this the edits were silently discarded.
  if (customer.customerId && parsed.data.customer_id) {
    const synced = await syncCustomerDetails(
      supabase,
      scope.branchId,
      customer.customerId,
      parsed.data,
    );
    if (!synced.ok) return synced;
  }

  // Track payment timestamp.
  let paidAtUpdate: string | null | undefined = undefined;
  if (parsed.data.paid && !oldPaid) paidAtUpdate = new Date().toISOString();
  if (!parsed.data.paid) paidAtUpdate = null;

  // Update order (use service client to bypass RLS)
  const { error: orderError } = await service
    .from("orders")
    .update({
      customer_id: customer.customerId,
      employee_id: scope.employeeId,
      status: parsed.data.status,
      paid: parsed.data.paid,
      ...(paidAtUpdate !== undefined ? { paid_at: paidAtUpdate } : {}),
      payment_method: parsed.data.payment_method,
      delivery: parsed.data.delivery,
      delivery_price: parsed.data.delivery_price,
      delivery_address: parsed.data.delivery_address ?? null,
      ...(parsed.data.pickup_at ? { pickup_at: parsed.data.pickup_at } : {}),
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

  // Handle cash delta
  const cashDelta = newContribution - oldContribution;

  if (cashDelta !== 0) {
    const cash = await adjustBranchCash(service, scope.branchId, cashDelta);
    if (!cash.ok) {
      console.error("Cash update error:", cash.error);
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
    const { error: logError } = await supabase.from("branch_cash_log").insert({
      branch_id: scope.branchId,
      amount: cashDelta,
      note,
      created_by: scope.userId,
      order_id: parsed.data.id,
    });

    if (logError) {
      console.error("Cash log error:", logError);
    }
  }

  revalidatePath("/branch/orders");
  revalidatePath("/branch/customers");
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
        pickup_at: string | null;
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

    const cash = await adjustBranchCash(service, scope.branchId, -totalPrice);
    if (!cash.ok) {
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

    // Credit the branch's canonical cash balance (optimistic, atomic).
    const cash = await adjustBranchCash(service, scope.branchId, totalPrice);
    if (!cash.ok) {
      return { ok: false, error: dict.orders.genericError };
    }

    // Mark order as paid (use service client to bypass RLS)
    const { error: paidError } = await service
      .from("orders")
      .update({ paid: true, paid_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", order.id);

    if (paidError) {
      // Compensate the credited cash before failing.
      await adjustBranchCash(service, scope.branchId, -totalPrice);
      console.error("Mark order paid error:", paidError);
      return { ok: false, error: dict.orders.genericError };
    }
  }

  // Mark order as completed only — finishing keeps the order visible in
  // history and reports. Soft deletion happens only via the explicit delete
  // action, never on finish.
  const { error } = await service
    .from("orders")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id);

  if (error) {
    console.error("Finish order error:", error);
    return { ok: false, error: dict.orders.genericError };
  }

  // Release baskets occupied by this order's items
  const { data: orderItems } = await supabase
    .from("order_items")
    .select("id")
    .eq("order_id", parsed.data.id);

  if (orderItems && orderItems.length > 0) {
    const itemIds = orderItems.map((i) => i.id);
    await supabase.from("basket_occupied").delete().in("order_item_id", itemIds);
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

  // Credit the branch's canonical cash balance (optimistic, atomic).
  const cash = await adjustBranchCash(service, scope.branchId, totalPrice);
  if (!cash.ok) {
    return { ok: false, error: dict.orders.genericError };
  }

  // Mark order as paid (use service client to bypass RLS)
  const { error } = await service
    .from("orders")
    .update({ paid: true, paid_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", order.id);

  if (error) {
    // Compensate the credited cash before failing.
    await adjustBranchCash(service, scope.branchId, -totalPrice);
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
// ── Product sales (branch employee) ─────────────────────────────────────────
export async function getBranchProductsAction(): Promise<
  { ok: true; products: Array<{ id: string; name: string; price: number; quantity: number; photo_url: string | null }> } | { ok: false; error: string }
> {
  const dict = await getDict();
  const session = await requireBranch();
  if (!session.branch) return { ok: false, error: dict.orders.unauthorized };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, name, price, quantity, photo_url")
    .eq("branch_id", session.branch.id)
    .eq("is_deleted", false)
    .order("name", { ascending: true });
  if (error) return { ok: false, error: dict.orders.genericError };
  return { ok: true, products: (data ?? []).map((p) => ({ ...p, price: Number(p.price) })) };
}

export async function createProductSaleAction(input: unknown): Promise<OrderActionResult> {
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

  const parsed = z.object({
    items: z.array(z.object({
      product_id: z.string().uuid(),
      quantity: z.number().int().positive(),
    })).min(1),
  }).safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.orders.genericError };

  const supabase = await createClient();
  // fetch products
  const ids = parsed.data.items.map((i) => i.product_id);
  const { data: products, error: pErr } = await supabase
    .from("products")
    .select("id, name, price, quantity")
    .eq("branch_id", scope.branchId)
    .in("id", ids);
  if (pErr || !products) return { ok: false, error: dict.orders.genericError };

  const byId = new Map(products.map((p) => [p.id, p]));
  let total = 0;
  for (const item of parsed.data.items) {
    const p = byId.get(item.product_id);
    if (!p || p.quantity < item.quantity) {
      return { ok: false, error: dict.orders.genericError };
    }
    total += Number(p.price) * item.quantity;
  }
  total = Math.round(total * 100) / 100;

  // create sale
  const { data: sale, error: saleErr } = await supabase
    .from("product_sales")
    .insert({ branch_id: scope.branchId, employee_id: scope.employeeId, total_price: total })
    .select("id")
    .single();
  if (saleErr || !sale) return { ok: false, error: dict.orders.genericError };

  const items = parsed.data.items.map((item) => {
    const p = byId.get(item.product_id)!;
    return {
      sale_id: sale.id,
      product_id: p.id,
      product_name: p.name,
      unit_price: Number(p.price),
      quantity: item.quantity,
    };
  });
  const { error: itemsErr } = await supabase.from("product_sale_items").insert(items);
  if (itemsErr) {
    await supabase.from("product_sales").delete().eq("id", sale.id);
    return { ok: false, error: dict.orders.genericError };
  }

  // decrement stock (service client bypasses RLS for branch employees)
  const serviceStock = createServiceClient();
  for (const item of parsed.data.items) {
    const p = byId.get(item.product_id)!;
    await serviceStock
      .from("products")
      .update({ quantity: p.quantity - item.quantity })
      .eq("id", p.id);
  }

  // cash
  const service = createServiceClient();
  const cash = await adjustBranchCash(service, scope.branchId, total);
  if (!cash.ok) {
    console.error("cash update failed", cash.error);
  }
  await service.from("branch_cash_log").insert({
    branch_id: scope.branchId,
    amount: total,
    note: "Product sale",
    created_by: scope.userId,
  });

  revalidatePath("/branch");
  return { ok: true, orderId: sale.id };
}
