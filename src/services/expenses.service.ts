import "server-only";

import { getSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import type { QueryResult } from "./result";

export type Expense = Database["public"]["Tables"]["expenses"]["Row"];

/** Expenses of one branch, newest first. */
export async function getBranchExpenses(
  branchId: string
): Promise<QueryResult<Expense>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .eq("branch_id", branchId)
    .order("created_at", { ascending: false });

  return { rows: data ?? [], error };
}
