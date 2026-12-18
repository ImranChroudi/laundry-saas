import "server-only";

import { getSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import type { QueryResult } from "./result";

export type CashLog = Database["public"]["Tables"]["branch_cash_log"]["Row"];

/**
 * Manual cash adjustments of a branch (newest first, capped).
 *
 * Automatic product-sale entries are hidden so this stays an adjustment log.
 */
export async function getBranchCashLog(
  branchId: string
): Promise<QueryResult<CashLog>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("branch_cash_log")
    .select("*")
    .eq("branch_id", branchId)
    .is("order_id", null)
    .or("note.is.null,note.neq.Product sale")
    .order("created_at", { ascending: false })
    .limit(100);

  return { rows: data ?? [], error };
}
