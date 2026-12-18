import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";

import { getSupabase } from "@/lib/supabase/server";

/**
 * Whether the signed-in user is a super admin, decided by the database helper
 * (same rule the RLS policies use) instead of duplicating the role check.
 *
 * Session resolution itself stays in `lib/auth/guard.ts`: it owns the Clerk →
 * profile lookup and the redirects, and is not part of this data layer.
 */
export async function isSuperAdmin(): Promise<{
  isSuperAdmin: boolean;
  error: PostgrestError | null;
}> {
  const supabase = await getSupabase();

  const { data, error } = await supabase.rpc("is_super_admin");

  return { isSuperAdmin: data ?? false, error };
}
