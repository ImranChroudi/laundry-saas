"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireSuperAdmin } from "@/lib/auth/guard";
import { writeBillingAudit } from "@/lib/billing/service";
import { addDays } from "@/lib/billing/state";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createServiceClient } from "@/lib/supabase/service";

export type BillingAdminActionResult =
  | { ok: true }
  | { ok: false; error: string };

const extendTrialSchema = z.object({
  organizationId: z.string().uuid(),
  days: z.coerce.number().int().min(1).max(90),
});

/**
 * Extend an organization's free trial by N days (super admin only).
 *
 * The new trial end is based on the later of now / existing trial end /
 * current period end, so an admin can never shorten remaining time. The
 * organization is put back into `trialing` with a fresh 5-day grace window
 * after the new trial end.
 */
export async function extendTrialAction(
  input: unknown
): Promise<BillingAdminActionResult> {
  const dict = await getDict();
  const session = await requireSuperAdmin();

  const parsed = extendTrialSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.billing.adminActionFailed };
  }

  const service = createServiceClient();
  const { data: organization, error: lookupError } = await service
    .from("organizations")
    .select(
      "id, subscription_status, trial_ends_at, current_period_end, grace_ends_at, plan_id, pending_plan_id, pending_plan_effective_at"
    )
    .eq("id", parsed.data.organizationId)
    .maybeSingle();

  if (lookupError || !organization) {
    return { ok: false, error: dict.billing.adminActionFailed };
  }

  if (organization.subscription_status === "paused") {
    return { ok: false, error: dict.billing.adminActionFailed };
  }

  const now = new Date();
  const candidates = [now];
  for (const value of [
    organization.trial_ends_at,
    organization.current_period_end,
  ]) {
    if (!value) continue;
    const date = new Date(value);
    if (!Number.isNaN(date.getTime()) && date.getTime() > now.getTime()) {
      candidates.push(date);
    }
  }
  const base = candidates.reduce((latest, candidate) =>
    candidate.getTime() > latest.getTime() ? candidate : latest
  );
  const newTrialEnd = addDays(base, parsed.data.days);
  const newGraceEnd = addDays(newTrialEnd, 5);

  const nextPatch = {
    subscription_status: "trialing",
    trial_ends_at: newTrialEnd.toISOString(),
    grace_ends_at: newGraceEnd.toISOString(),
    current_period_start: null,
    current_period_end: null,
    // A scheduled downgrade now takes effect when the extended trial ends.
    pending_plan_effective_at: organization.pending_plan_id
      ? newTrialEnd.toISOString()
      : null,
  };

  const { error: updateError } = await service
    .from("organizations")
    .update(nextPatch)
    .eq("id", organization.id);

  if (updateError) {
    console.error("[billing] extend trial failed:", updateError);
    return { ok: false, error: dict.billing.adminActionFailed };
  }

  await writeBillingAudit({
    organizationId: organization.id,
    actorProfileId: session.profile.id,
    actorRole: session.profile.role,
    action: "trial.extended",
    before: {
      subscription_status: organization.subscription_status,
      trial_ends_at: organization.trial_ends_at,
      grace_ends_at: organization.grace_ends_at,
      current_period_end: organization.current_period_end,
    },
    after: nextPatch,
    metadata: { days: parsed.data.days },
  });

  revalidatePath("/super-admin");
  revalidatePath("/super-admin/billing");
  revalidatePath("/super-admin/organizations");
  revalidatePath("/admin");
  revalidatePath("/admin/billing");
  return { ok: true };
}
