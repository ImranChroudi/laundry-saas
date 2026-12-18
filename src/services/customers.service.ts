import "server-only";

import { getSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import type { QueryResult } from "./result";

export type Customer = Database["public"]["Tables"]["customers"]["Row"];

/** Customer row as the branch customers board renders it. */
export type BranchCustomerRow = Pick<
  Customer,
  | "id"
  | "branch_id"
  | "name"
  | "phone"
  | "customer_number"
  | "created_at"
  | "deleted_at"
>;

/** Customer columns the order form searches over. */
export type OrderFormCustomer = Pick<
  Customer,
  "id" | "name" | "phone" | "customer_number"
>;

/** Every customer of a branch (including soft-deleted), newest first. */
export async function getBranchCustomers(
  branchId: string
): Promise<QueryResult<BranchCustomerRow>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("customers")
    .select(
      "id, branch_id, name, phone, customer_number, created_at, deleted_at"
    )
    .eq("branch_id", branchId)
    .order("created_at", { ascending: false });

  return { rows: data ?? [], error };
}

/** Live customers of a branch for the order form, ordered by name. */
export async function getBranchOrderFormCustomers(
  branchId: string
): Promise<QueryResult<OrderFormCustomer>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("customers")
    .select("id, name, phone, customer_number")
    .eq("branch_id", branchId)
    .eq("is_deleted", false)
    .order("name");

  return { rows: data ?? [], error };
}
