import "server-only";

import type { AdminUser } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import { getSupabase } from "@/lib/supabase/server";

export type SidebarBranch = {
  id: string;
  name: string;
};

/**
 * Branches shown in the admin sidebar, limited to the caller's branch access
 * (super admins get every branch). Data access lives here so `layout.tsx`
 * stays markup-only.
 */
export async function fetchSidebarBranches(
  session: AdminUser
): Promise<SidebarBranch[]> {
  const supabase = await getSupabase();

  const query = supabase
    .from("branches")
    .select("id, name")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  if (session.profile.role === ROLE.SUPER_ADMIN) {
    const { data } = await query;
    return data ?? [];
  }

  const branchIds = session.access.branchScope.branchIds;
  if (branchIds.length === 0) return [];

  const { data } = await query.in("id", branchIds);
  return data ?? [];
}

/** Whether the organization has at least one non-deleted branch. */
export async function organizationHasBranches(
  organizationId: string
): Promise<boolean> {
  const supabase = await getSupabase();

  const { count } = await supabase
    .from("branches")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .is("deleted_at", null);

  return (count ?? 0) > 0;
}
