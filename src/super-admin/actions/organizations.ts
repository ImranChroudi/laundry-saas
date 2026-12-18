"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireSuperAdmin } from "@/lib/auth/guard";
import { addBillingMonth } from "@/lib/billing/currency";
import { addDays } from "@/lib/billing/state";
import { writeBillingAudit } from "@/lib/billing/service";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createServiceClient } from "@/lib/supabase/service";

export type OrganizationActionResult =
  | { ok: true }
  | { ok: false; error: string };

const setActiveSchema = z.object({
  id: z.string().uuid(),
  active: z.boolean(),
});

/**
 * Activate / deactivate a tenant.
 *
 * `paused` is the schema's deactivated state. Activating manually grants a
 * fresh paid period (manual override) so the billing clock does not keep an
 * organization blocked. Every toggle is written to the billing audit log.
 */
export async function setOrganizationActiveAction(
  input: unknown
): Promise<OrganizationActionResult> {
  const dict = await getDict();
  const session = await requireSuperAdmin();

  const parsed = setActiveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.organizations.genericError };
  }

  if (
    !parsed.data.active &&
    parsed.data.id === session.profile.organization_id
  ) {
    return { ok: false, error: dict.organizations.cannotDeactivateCurrent };
  }

  const service = createServiceClient();

  const { data: organization, error: lookupError } = await service
    .from("organizations")
    .select(
      "id, subscription_status, plan_id, current_period_end, grace_ends_at, pending_plan_id"
    )
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (lookupError || !organization) {
    return { ok: false, error: dict.organizations.genericError };
  }

  const now = new Date();
  const nextPeriodEnd = parsed.data.active ? addBillingMonth(now) : null;
  const patch = parsed.data.active
    ? {
        subscription_status: "active",
        trial_ends_at: null,
        current_period_start: now.toISOString(),
        current_period_end: nextPeriodEnd!.toISOString(),
        grace_ends_at: addDays(nextPeriodEnd!, 5).toISOString(),
      }
    : { subscription_status: "paused" };

  const { error: updateError } = await service
    .from("organizations")
    .update(patch)
    .eq("id", parsed.data.id);

  if (updateError) {
    return { ok: false, error: dict.organizations.genericError };
  }

  await writeBillingAudit({
    organizationId: organization.id,
    actorProfileId: session.profile.id,
    actorRole: session.profile.role,
    action: parsed.data.active ? "subscription.manually_activated" : "subscription.manually_paused",
    before: {
      subscription_status: organization.subscription_status,
      current_period_end: organization.current_period_end,
      grace_ends_at: organization.grace_ends_at,
    },
    after: patch,
  });

  revalidatePath("/super-admin");
  revalidatePath("/super-admin/organizations");
  revalidatePath("/super-admin/billing");
  return { ok: true };
}
