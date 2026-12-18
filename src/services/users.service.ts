import "server-only";

import { getSupabase } from "@/lib/supabase/server";

/** Profile columns the branch order list shows next to an employee name. */
export type StaffPhone = {
  full_name: string;
  phone: string | null;
};

/** Users granted access to one branch. */
export async function getBranchUserIds(branchId: string): Promise<string[]> {
  const supabase = await getSupabase();

  const { data } = await supabase
    .from("branch_user_access")
    .select("user_id")
    .eq("branch_id", branchId);

  return (data ?? []).map((row) => row.user_id);
}

/** Profiles of the given users (empty when the id list is empty). */
export async function getStaffProfiles(
  userIds: string[]
): Promise<StaffPhone[]> {
  if (userIds.length === 0) return [];

  const supabase = await getSupabase();

  const { data } = await supabase
    .from("profiles")
    .select("full_name, phone")
    .in("id", userIds);

  return data ?? [];
}

/**
 * Employee phones by name for a branch.
 *
 * The `employees` table stores no phone, so the number is looked up through the
 * auth profile of every user granted access to the branch.
 */
export async function getBranchStaffPhones(
  branchId: string
): Promise<Record<string, string | null>> {
  const userIds = await getBranchUserIds(branchId);
  const profiles = await getStaffProfiles(userIds);

  return Object.fromEntries(
    profiles.map((profile) => [profile.full_name, profile.phone])
  );
}
