import "server-only";

import { getSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import type { QueryResult } from "./result";

export type Service = Database["public"]["Tables"]["services"]["Row"];
export type ServiceCategory =
  Database["public"]["Tables"]["service_categories"]["Row"];

/** Catalog row shown in the branch order form (only the columns it needs). */
export type OrderFormService = Pick<
  Service,
  | "id"
  | "name"
  | "price"
  | "has_serial"
  | "serial_number"
  | "category_id"
  | "image_url"
>;

export type OrderFormServiceCategory = Pick<
  ServiceCategory,
  "id" | "name" | "sort_order"
>;

/** Every service of a branch (admin panel keeps deleted rows visible). */
export async function getBranchServices(
  branchId: string
): Promise<QueryResult<Service>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("branch_id", branchId)
    .order("name", { ascending: true });

  return { rows: data ?? [], error };
}

/** Every non-deleted service of a branch, in the order the form lists them. */
export async function getBranchOrderFormServices(
  branchId: string
): Promise<QueryResult<OrderFormService>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("services")
    .select("id, name, price, has_serial, serial_number, category_id, image_url")
    .eq("branch_id", branchId)
    .eq("is_deleted", false)
    .order("name");

  return { rows: data ?? [], error };
}

/** Non-deleted categories of a branch, in display order. */
export async function getBranchServiceCategories(
  branchId: string
): Promise<QueryResult<ServiceCategory>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("service_categories")
    .select("*")
    .eq("branch_id", branchId)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true });

  return { rows: data ?? [], error };
}

/** Category columns the order form groups services by. */
export async function getBranchOrderFormCategories(
  branchId: string
): Promise<QueryResult<OrderFormServiceCategory>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("service_categories")
    .select("id, name, sort_order")
    .eq("branch_id", branchId)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true });

  return { rows: data ?? [], error };
}
