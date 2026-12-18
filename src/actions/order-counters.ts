"use server";

import { revalidatePath } from "next/cache";

import {
  buildAdminAccess,
  canAccessBranch,
  getProfileBillingEvaluation,
  getSessionProfile,
  type AdminUser,
} from "@/lib/auth/guard";
import { canOperate } from "@/lib/auth/roles";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getSupabase } from "@/lib/supabase/server";
import {
  increaseOrderCounterSchema,
} from "@/lib/validators/branch-operations";

type CounterActionResult =
  | { ok: true; changed: boolean; current: number; next: number }
  | { ok: false; error: string };

/**
 * Admins raise a branch's order counter.
 *
 * A super admin can edit every branch; a regular admin only the branches they
 * are assigned to. The database enforces the same rule inside
 * `increase_order_counter`:
 *   * the RPC checks admin role + branch access,
 *   * `increase_order_counter` validates new_value >= current,
 *   * the BEFORE UPDATE trigger `prevent_order_counter_decrease` hard-blocks
 *     any attempt to lower the counter, even bypassing the RPC.
 * This action checks the caller's role/scope first for a localized error.
 */
export async function increaseOrderCounterAction(
  input: unknown
): Promise<CounterActionResult> {
  const dict = await getDict();
  const supabase = await getSupabase();

  const session = await getSessionProfile();
  if (!session || !session.profile.is_active || !canOperate(session.profile.role)) {
    return { ok: false, error: dict.branchDetail.notAuthorized };
  }

  const parsed = increaseOrderCounterSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  // Branch isolation: super_admin is global, admin must be assigned.
  const access = await buildAdminAccess(session.profile);
  const admin: AdminUser = {
    user: { id: session.profile.id, email: session.email },
    profile: {
      id: session.profile.id,
      role: session.profile.role,
      full_name: session.profile.full_name,
      is_active: session.profile.is_active,
      organization_id: session.profile.organization_id,
    },
    access,
    billing: getProfileBillingEvaluation(session.profile),
  };
  if (!canAccessBranch(admin, parsed.data.branch_id)) {
    return { ok: false, error: dict.branchDetail.notAuthorized };
  }

  const { data, error } = await supabase.rpc("increase_order_counter", {
    p_branch_id: parsed.data.branch_id,
    p_new_value: parsed.data.new_value,
  });

  if (error) {
    // Trigger/function rejection surfaced as an RPC error: treat as decrease.
    if (/cannot be decreased|forbidden/i.test(error.message)) {
      return { ok: false, error: dict.counters.cannotDecrease };
    }
    return { ok: false, error: dict.counters.genericError };
  }

  const r = (data ?? {}) as {
    ok?: boolean;
    changed?: boolean;
    current?: number;
    next?: number;
  };

  if (r.ok === false) {
    return { ok: false, error: dict.counters.cannotDecrease };
  }

  if (r.current === undefined || r.next === undefined) {
    return { ok: false, error: dict.counters.genericError };
  }

  revalidatePath(`/admin/branches/${parsed.data.branch_id}`);
  return {
    ok: true,
    changed: r.changed === true,
    current: r.current,
    next: r.next,
  };
}

export type { CounterActionResult };

/** Overload types passed to the board so the client can display audit rows. */
export type CounterAuditRow = {
  id: string;
  branch_id: string;
  previous_value: number;
  new_value: number;
  created_at: string;
  changed_by: { id: string; full_name: string } | null;
};

export type CounterRow = {
  branch_id: string;
  branch_name: string;
  current_order_number: number;
};