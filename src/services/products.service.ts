import "server-only";

import { getSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import type { QueryResult } from "./result";

export type Product = Database["public"]["Tables"]["products"]["Row"];

/** Sellable product as the branch pages render it. */
export type BranchProductRow = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  photo_url: string | null;
};

/** Every product of a branch (admin panel keeps soft-deleted rows visible). */
export async function getBranchProducts(
  branchId: string
): Promise<QueryResult<Product>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("branch_id", branchId)
    .order("name", { ascending: true });

  return { rows: data ?? [], error };
}

/**
 * Products a branch employee can sell: live rows of their branch only, already
 * narrowed to the columns the list renders.
 */
export async function getBranchStoreProducts(
  branchId: string
): Promise<QueryResult<BranchProductRow>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("products")
    .select("id, name, price, quantity, photo_url")
    .eq("branch_id", branchId)
    .eq("is_deleted", false)
    .order("name", { ascending: true });

  return {
    rows: (data ?? []).map((product) => ({
      ...product,
      price: Number(product.price),
    })),
    error,
  };
}
