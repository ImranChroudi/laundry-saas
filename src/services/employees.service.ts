import "server-only";

import { getSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import type { QueryResult } from "./result";

export type Employee = Database["public"]["Tables"]["employees"]["Row"];

/** Employees of one branch, ordered by name. */
export async function getBranchEmployees(
  branchId: string
): Promise<QueryResult<Employee>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("employees")
    .select("*")
    .eq("branch_id", branchId)
    .order("name", { ascending: true });

  return { rows: data ?? [], error };
}
