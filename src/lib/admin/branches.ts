import type { BranchOption } from "@/components/admin/branch-select";
import type { AdminUser } from "@/lib/auth/guard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import type { createClient } from "@/lib/supabase/server";

const NO_BRANCH = "00000000-0000-0000-0000-000000000000";

/**
 * Branches the signed-in admin may operate on, already narrowed by the same
 * scope the RLS helpers use (super_admin = every branch).
 *
 * The caller passes its request-scoped Supabase client so the branch list and
 * the page data are fetched from a single client.
 */
export async function fetchAccessibleBranches(
  supabase: Awaited<ReturnType<typeof createClient>>,
  session: AdminUser
): Promise<BranchOption[]> {
  const scope = session.access.branchScope;

  let query = supabase
    .from("branches")
    .select("id, name")
    .is("deleted_at", null);

  if (!scope.isGlobal) {
    query = query.in(
      "id",
      scope.branchIds.length ? scope.branchIds : [NO_BRANCH]
    );
  }

  const { data, error } = await query.order("name", { ascending: true });

  if (error) {
    console.error(
      `[admin/branches] query failed: ${formatSupabaseError(error)}`
    );
  }

  return (data ?? []) as BranchOption[];
}
