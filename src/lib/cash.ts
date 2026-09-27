import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Atomically apply a signed delta to a branch's cash balance.
 *
 * `branches.cash_balance` is the single source of truth for branch cash.
 * The update uses an optimistic-concurrency guard (`.eq("cash_balance", prev)`)
 * and retries on contention so concurrent order payments/cancellations can't
 * lose updates.
 */
export async function adjustBranchCash(
  supabase: SupabaseClient,
  branchId: string,
  delta: number,
): Promise<{ ok: true; cash_balance: number } | { ok: false; error: string }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: branch, error } = await supabase
      .from("branches")
      .select("cash_balance")
      .eq("id", branchId)
      .maybeSingle();

    if (error) {
      console.error(`[cash] read failed for branch ${branchId}`, error);
      return { ok: false, error: "CASH_READ_FAILED" };
    }

    const prev = Number(branch?.cash_balance ?? 0);
    const next = Math.round((prev + delta) * 100) / 100;

    const { data, error: updateError } = await supabase
      .from("branches")
      .update({ cash_balance: next, updated_at: new Date().toISOString() })
      .eq("id", branchId)
      .eq("cash_balance", prev)
      .select("cash_balance")
      .maybeSingle();

    if (updateError) {
      console.error(`[cash] update failed for branch ${branchId}`, updateError);
      return { ok: false, error: "CASH_UPDATE_FAILED" };
    }

    if (data) {
      return { ok: true, cash_balance: Number(data.cash_balance) };
    }
  }

  console.error(`[cash] concurrent update for branch ${branchId} (3 attempts)`);
  return { ok: false, error: "CASH_CONFLICT" };
}