"use server";

import { revalidatePath } from "next/cache";

import { getProfileByUserId } from "@/lib/auth/guard";
import { canAccessDashboard } from "@/lib/auth/roles";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import {
  increaseOrderCounterSchema,
} from "@/lib/validators/branch-operations";

type CounterActionResult =
  | { ok: true; changed: boolean; current: number; next: number }
  | { ok: false; error: string };

/**
 * Super Admin increases a branch's order counter.
 *
 * The increase-only rule is enforced by the database itself:
 *   * `increase_order_counter` validates new_value >= current
 *   * the BEFORE UPDATE trigger `prevent_order_counter_decrease` hard-blocks
 *     any attempt to lower the counter, even bypassing the RPC.
 * This action only needs to check the caller's role and shape the result.
 */
export async function increaseOrderCounterAction(
  input: unknown
): Promise<CounterActionResult> {
  const dict = await getDict();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: dict.branchDetail.notAuthorized };

  const profile = await getProfileByUserId(user.id);
  if (!profile || !canAccessDashboard(profile.role)) {
    return { ok: false, error: dict.branchDetail.notAuthorized };
  }

  const { data: isSuper, error: superError } = await supabase.rpc(
    "is_super_admin"
  );
  if (superError || !isSuper) {
    return { ok: false, error: dict.branchDetail.notAuthorized };
  }

  const parsed = increaseOrderCounterSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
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