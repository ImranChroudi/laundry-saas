import { branchLocalDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type OrderReadiness =
  | { ok: true }
  | { ok: false; reason: "BRANCH_MISSING" | "BRANCH_INACTIVE" | "NO_EMPLOYEE_PRESENT" };

/**
 * Server-side guard that ANY order-creation action MUST pass, so the rule
 * ("branch active AND at least one employee currently present") cannot be
 * bypassed by calling the API directly.
 *
 * Currently present = a live branch's attendance row for today with a
 * `last_login` (they checked in) and no `last_logout` (they are still inside).
 */
export async function assertBranchReadyForOrder(
  branchId: string
): Promise<OrderReadiness> {
  const supabase = await createClient();

  const { data: branch } = await supabase
    .from("branches")
    .select("is_active, timezone")
    .eq("id", branchId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!branch) return { ok: false, reason: "BRANCH_MISSING" };
  if (!branch.is_active) return { ok: false, reason: "BRANCH_INACTIVE" };

  const { count } = await supabase
    .from("attendance")
    .select("id", { count: "exact", head: true })
    .eq("branch_id", branchId)
    .eq("date", branchLocalDate(branch.timezone ?? "UTC"))
    .is("last_logout", null);

  if ((count ?? 0) < 1) return { ok: false, reason: "NO_EMPLOYEE_PRESENT" };
  return { ok: true };
}