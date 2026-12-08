"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireOperational } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createServiceClient } from "@/lib/supabase/service";

export type UpgradeRequestResult = { ok: true } | { ok: false; error: string };

const requestSchema = z.object({
  planId: z.string().trim().min(1).max(80),
});

/**
 * Record an organization's request to move to another plan.
 *
 * The request is stored as an `incomplete` subscription so the platform team
 * can follow up and activate the new plan. Organization admins cannot change
 * the plan themselves (and can no longer disable features).
 */
export async function requestPlanUpgradeAction(
  input: unknown
): Promise<UpgradeRequestResult> {
  const dict = await getDict();
  const session = await requireOperational();

  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.upgrade.genericError };
  }

  const organizationId = session.profile.organization_id;
  const service = createServiceClient();

  const [organizationResult, planResult] = await Promise.all([
    service
      .from("organizations")
      .select("plan_id")
      .eq("id", organizationId)
      .maybeSingle(),
    service
      .from("plans")
      .select("id, is_active")
      .eq("id", parsed.data.planId)
      .maybeSingle(),
  ]);

  if (organizationResult.error || planResult.error) {
    console.error(
      "[upgrade] lookup failed:",
      organizationResult.error ?? planResult.error
    );
    return { ok: false, error: dict.upgrade.genericError };
  }

  if (!planResult.data || !planResult.data.is_active) {
    return { ok: false, error: dict.upgrade.genericError };
  }

  if (organizationResult.data?.plan_id === parsed.data.planId) {
    return { ok: false, error: dict.upgrade.currentPlanError };
  }

  // Avoid piling up duplicate requests while one is still pending.
  const { data: existing, error: existingError } = await service
    .from("subscriptions")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("plan_id", parsed.data.planId)
    .eq("status", "incomplete")
    .limit(1)
    .maybeSingle();

  if (existingError) {
    console.error("[upgrade] pending request lookup failed:", existingError);
    return { ok: false, error: dict.upgrade.genericError };
  }

  if (!existing) {
    const { error: insertError } = await service
      .from("subscriptions")
      .insert({
        organization_id: organizationId,
        plan_id: parsed.data.planId,
        status: "incomplete",
      });

    if (insertError) {
      console.error("[upgrade] request insert failed:", insertError);
      return { ok: false, error: dict.upgrade.genericError };
    }
  }

  revalidatePath("/admin/upgrade");
  revalidatePath("/admin/features");
  return { ok: true };
}
