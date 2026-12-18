import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";

import { getSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import type { QueryResult } from "./result";

export type Order = Database["public"]["Tables"]["orders"]["Row"];
export type OrderItem = Database["public"]["Tables"]["order_items"]["Row"];
export type OrderCounter =
  Database["public"]["Tables"]["branch_order_counters"]["Row"];
export type Customer = Database["public"]["Tables"]["customers"]["Row"];

/** Order row with its line items, as the order edit form consumes it. */
export type OrderWithItems = Order & { order_items: OrderItem[] };

/** Order row shown in the branch detail "recent orders" panel. */
export type RecentOrderRow = Pick<
  Order,
  "order_number" | "status" | "paid" | "total_price" | "created_at"
> & {
  customer: Pick<Customer, "name" | "phone"> | null;
};

/** Counter row narrowed to the columns the board renders. */
export type BranchOrderCounter = Pick<
  OrderCounter,
  "branch_id" | "current_order_number"
>;

/** Latest orders of a branch, newest first. */
export async function getRecentBranchOrders(
  branchId: string,
  limit = 10
): Promise<QueryResult<RecentOrderRow>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("orders")
    .select(
      "order_number, status, paid, total_price, created_at, customer:customers(name, phone)"
    )
    .eq("branch_id", branchId)
    .order("created_at", { ascending: false })
    .limit(limit);

  return { rows: (data ?? []) as RecentOrderRow[], error };
}

/** Highest order number already used at a branch, or `null` when it has none. */
export async function getLatestOrderNumber(
  branchId: string
): Promise<{ orderNumber: number | null; error: PostgrestError | null }> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("orders")
    .select("order_number")
    .eq("branch_id", branchId)
    .order("order_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  return { orderNumber: data?.order_number ?? null, error };
}

/**
 * Counter row of a branch, created on first use and seeded with the highest
 * order number the branch already issued.
 */
export async function getOrCreateBranchOrderCounter(
  branchId: string
): Promise<{ counter: BranchOrderCounter | null; error: PostgrestError | null }> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("branch_order_counters")
    .select("branch_id, current_order_number")
    .eq("branch_id", branchId)
    .maybeSingle();

  if (data) return { counter: data, error };

  const { orderNumber } = await getLatestOrderNumber(branchId);

  const { data: newCounter, error: createCounterError } = await supabase
    .from("branch_order_counters")
    .insert({
      branch_id: branchId,
      current_order_number: orderNumber ?? 0,
    })
    .select("branch_id, current_order_number")
    .maybeSingle();

  if (!createCounterError && newCounter) {
    return { counter: newCounter, error: null };
  }

  return { counter: null, error };
}

/** Order with its line items, scoped to the branch it belongs to. */
export async function getOrderForEdit(
  orderId: string,
  branchId: string
): Promise<OrderWithItems | null> {
  const supabase = await getSupabase();

  const { data } = await supabase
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
      `
    )
    .eq("id", orderId)
    .eq("branch_id", branchId)
    .single();

  return (data as OrderWithItems | null) ?? null;
}

/**
 * Whether a basket number is free at a branch.
 *
 * `excludeOrderId` ignores the baskets held by one order, so re-saving an order
 * does not collide with its own baskets.
 */
export async function isBasketAvailable({
  branchId,
  basketNumber,
  excludeOrderId,
}: {
  branchId: string;
  basketNumber: string;
  excludeOrderId?: string | null;
}): Promise<boolean> {
  const supabase = await getSupabase();

  let query = supabase
    .from("basket_occupied")
    .select("id, order_item_id")
    .eq("branch_id", branchId)
    .eq("basket_number", basketNumber);

  if (excludeOrderId) {
    const { data: items } = await supabase
      .from("order_items")
      .select("id")
      .eq("order_id", excludeOrderId);

    if (items && items.length > 0) {
      const excludeIds = items.map((item) => item.id);
      query = query.not("order_item_id", "in", `(${excludeIds.join(",")})`);
    }
  }

  const { data, error } = await query.maybeSingle();

  if (error) throw error;

  return !data;
}
