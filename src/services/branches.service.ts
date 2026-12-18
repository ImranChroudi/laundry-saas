import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";

import type { BranchOption } from "@/components/admin/branch-select";
import { fetchAccessibleBranches } from "@/lib/admin/branches";
import type { AdminUser } from "@/lib/auth/guard";
import { getSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import type { QueryResult } from "./result";

export type Branch = Database["public"]["Tables"]["branches"]["Row"];

export type BranchSummary = {
  id: string;
  name: string;
  is_active: boolean;
};

/** Single branch row (all columns) for the branch detail board. */
export async function getBranchById(
  branchId: string
): Promise<{ branch: Branch | null; error: PostgrestError | null }> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("branches")
    .select("*")
    .eq("id", branchId)
    .maybeSingle();

  return { branch: data, error };
}

/**
 * Branch picker options the signed-in admin may operate on. Delegates to the
 * existing scope helper so the access rules live in one place.
 */
export async function getAccessibleBranchOptions(
  session: AdminUser
): Promise<BranchOption[]> {
  const supabase = await getSupabase();
  return fetchAccessibleBranches(supabase, session);
}

/** Every non-deleted branch, for the super-admin user form. */
export async function getBranchSummaries(): Promise<
  QueryResult<BranchSummary>
> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("branches")
    .select("id, name, is_active")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  return { rows: data ?? [], error };
}
