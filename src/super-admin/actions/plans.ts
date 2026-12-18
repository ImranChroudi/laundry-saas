"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireSuperAdmin } from "@/lib/auth/guard";
import { writeBillingAudit } from "@/lib/billing/service";
import { FEATURE_KEYS, normalizeFeatures } from "@/lib/features";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createServiceClient } from "@/lib/supabase/service";

export type PlanActionResult = { ok: true } | { ok: false; error: string };

const featureKeySchema = z.enum(FEATURE_KEYS);

const planSchema = z.object({
  id: z.string().trim().optional(),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional().nullable(),
  price: z.coerce.number().min(0).max(1_000_000),
  currency: z.string().trim().min(1).max(8),
  features: z.array(featureKeySchema),
  isActive: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(9999),
});

const assignPlanSchema = z.object({
  organizationId: z.string().uuid(),
  planId: z.string().trim().min(1),
});

const organizationFeatureSchema = z.object({
  organizationId: z.string().uuid(),
  featureKey: featureKeySchema,
  enabled: z.boolean(),
});

function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || `plan-${Date.now()}`;
}

/**
 * Keep `organization_features` in sync with a plan's feature list:
 *  - drop features the plan no longer includes,
 *  - add new plan features (enabled by default),
 *  - keep the organization's existing on/off choices for features that stay.
 */
async function syncOrganizationFeatures(
  organizationIds: string[],
  features: readonly string[]
): Promise<void> {
  if (organizationIds.length === 0) return;
  const service = createServiceClient();

  const quoted = features.map((feature) => `"${feature}"`).join(",");
  for (const organizationId of organizationIds) {
    let deletion = service
      .from("organization_features")
      .delete()
      .eq("organization_id", organizationId);
    if (features.length > 0) {
      deletion = deletion.not("feature_key", "in", `(${quoted})`);
    }
    const { error: deleteError } = await deletion;
    if (deleteError) throw deleteError;

    if (features.length === 0) continue;
    const { error: insertError } = await service
      .from("organization_features")
      .upsert(
        features.map((feature) => ({
          organization_id: organizationId,
          feature_key: feature,
          enabled: true,
        })),
        {
          onConflict: "organization_id,feature_key",
          ignoreDuplicates: true,
        }
      );
    if (insertError) throw insertError;
  }
}

async function organizationIdsOnPlan(planId: string): Promise<string[]> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("organizations")
    .select("id")
    .eq("plan_id", planId);
  if (error) throw error;
  return (data ?? []).map((row) => row.id);
}

/** Create a plan, or update one when `id` is provided. */
export async function upsertPlanAction(input: unknown): Promise<PlanActionResult> {
  const dict = await getDict();
  await requireSuperAdmin();

  const parsed = planSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.plans.genericError };
  }

  const service = createServiceClient();
  const features = normalizeFeatures(parsed.data.features);

  let planId = parsed.data.id;
  if (planId) {
    const { data: existing, error: existingError } = await service
      .from("plans")
      .select("id")
      .eq("id", planId)
      .maybeSingle();
    if (existingError) {
      console.error("[plans] lookup failed:", existingError);
      return { ok: false, error: dict.plans.genericError };
    }
    if (!existing) {
      return { ok: false, error: dict.plans.genericError };
    }
  } else {
    planId = slugify(parsed.data.name);
    // Resolve slug collisions by appending a counter.
    let attempt = 1;
    // Bounded loop: 50 attempts is far beyond realistic collisions.
    while (attempt <= 50) {
      const { data: taken } = await service
        .from("plans")
        .select("id")
        .eq("id", planId)
        .maybeSingle();
      if (!taken) break;
      attempt += 1;
      planId = `${slugify(parsed.data.name)}-${attempt}`;
    }
  }

  const { error: upsertError } = await service.from("plans").upsert(
    {
      id: planId,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      price: parsed.data.price,
      currency: parsed.data.currency,
      features,
      is_active: parsed.data.isActive,
      sort_order: parsed.data.sortOrder,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );

  if (upsertError) {
    console.error("[plans] upsert failed:", upsertError);
    return { ok: false, error: dict.plans.genericError };
  }

  try {
    const organizationIds = await organizationIdsOnPlan(planId);
    await syncOrganizationFeatures(organizationIds, features);
  } catch (error) {
    console.error("[plans] feature sync failed:", error);
    return { ok: false, error: dict.plans.genericError };
  }

  revalidatePath("/super-admin/plans");
  revalidatePath("/super-admin/organizations");
  revalidatePath("/super-admin");
  revalidatePath("/admin/features");
  return { ok: true };
}

/** Assign a plan to an organization and materialise its features. */
export async function setOrganizationPlanAction(
  input: unknown
): Promise<PlanActionResult> {
  const dict = await getDict();
  const session = await requireSuperAdmin();

  const parsed = assignPlanSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.plans.genericError };
  }

  const service = createServiceClient();
  const [planResult, orgResult] = await Promise.all([
    service
      .from("plans")
      .select("id, features")
      .eq("id", parsed.data.planId)
      .maybeSingle(),
    service
      .from("organizations")
      .select("plan_id, pending_plan_id")
      .eq("id", parsed.data.organizationId)
      .maybeSingle(),
  ]);
  const plan = planResult.data;
  const planError = planResult.error;

  if (planError || !plan) {
    return { ok: false, error: dict.plans.genericError };
  }

  const { error: updateError } = await service
    .from("organizations")
    .update({
      plan_id: plan.id,
      pending_plan_id: null,
      pending_plan_effective_at: null,
    })
    .eq("id", parsed.data.organizationId);

  if (updateError) {
    console.error("[plans] assign failed:", updateError);
    return { ok: false, error: dict.plans.genericError };
  }

  await writeBillingAudit({
    organizationId: parsed.data.organizationId,
    actorProfileId: session.profile.id,
    actorRole: session.profile.role,
    action: "plan.admin_changed",
    before: {
      plan_id: orgResult.data?.plan_id ?? null,
      pending_plan_id: orgResult.data?.pending_plan_id ?? null,
    },
    after: { plan_id: plan.id, pending_plan_id: null },
  });

  try {
    await syncOrganizationFeatures(
      [parsed.data.organizationId],
      normalizeFeatures(plan.features ?? [])
    );
  } catch (error) {
    console.error("[plans] assign feature sync failed:", error);
    return { ok: false, error: dict.plans.genericError };
  }

  revalidatePath("/super-admin/organizations");
  revalidatePath("/super-admin");
  revalidatePath("/admin/features");
  revalidatePath("/admin");
  return { ok: true };
}

/** Turn a single plan feature on/off for one organization. */
export async function setOrganizationFeatureAction(
  input: unknown
): Promise<PlanActionResult> {
  const dict = await getDict();
  await requireSuperAdmin();

  const parsed = organizationFeatureSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.features.genericError };
  }

  const service = createServiceClient();
  const { data: organization, error: organizationError } = await service
    .from("organizations")
    .select("plan_id")
    .eq("id", parsed.data.organizationId)
    .maybeSingle();

  if (organizationError || !organization?.plan_id) {
    return { ok: false, error: dict.features.genericError };
  }

  const { data: plan, error: planError } = await service
    .from("plans")
    .select("features")
    .eq("id", organization.plan_id)
    .maybeSingle();

  const planFeatures = normalizeFeatures(plan?.features ?? []);
  if (planError || !planFeatures.includes(parsed.data.featureKey)) {
    return { ok: false, error: dict.plans.planFeaturesHint };
  }

  const { error: upsertError } = await service
    .from("organization_features")
    .upsert(
      {
        organization_id: parsed.data.organizationId,
        feature_key: parsed.data.featureKey,
        enabled: parsed.data.enabled,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "organization_id,feature_key" }
    );

  if (upsertError) {
    console.error("[plans] feature toggle failed:", upsertError);
    return { ok: false, error: dict.features.genericError };
  }

  revalidatePath("/super-admin/organizations");
  revalidatePath("/admin/features");
  revalidatePath("/admin");
  return { ok: true };
}
