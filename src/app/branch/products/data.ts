import "server-only";

import { formatSupabaseError } from "@/lib/supabase/errors";
import { getBranchStoreProducts } from "@/services/products.service";

import type { BranchProductRow } from "@/services/products.service";

export type { BranchProductRow };

/**
 * Products visible to a branch employee, already limited to their branch and
 * to non-deleted rows. Kept out of the page so markup stays presentational.
 */
export async function fetchBranchProducts(
  branchId: string
): Promise<BranchProductRow[]> {
  const { rows, error } = await getBranchStoreProducts(branchId);

  if (error) {
    console.error(
      `[branch/products] query failed: ${formatSupabaseError(error)}`
    );
  }

  return rows;
}
