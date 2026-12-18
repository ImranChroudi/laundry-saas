import "server-only";

import { getSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import type { QueryResult } from "./result";

export type ProductSale =
  Database["public"]["Tables"]["product_sales"]["Row"];
export type ProductSaleItem =
  Database["public"]["Tables"]["product_sale_items"]["Row"];

export type ProductSaleWithItems = ProductSale & {
  product_sale_items: ProductSaleItem[];
};

/** Product sales of a branch with their line items, newest first. */
export async function getBranchProductSales(
  branchId: string
): Promise<QueryResult<ProductSaleWithItems>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("product_sales")
    .select("*, product_sale_items(*)")
    .eq("branch_id", branchId)
    .order("created_at", { ascending: false });

  return { rows: (data ?? []) as ProductSaleWithItems[], error };
}
