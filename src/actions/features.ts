"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireOperational } from "@/lib/auth/guard";
import { FEATURE_KEYS } from "@/lib/features";
import { getOrganizationFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createServiceClient } from "@/lib/supabase/service";

export type FeatureActionResult = { ok: true } | { ok: false; error: string };

const toggleSchema = z.object({
  featureKey: z.enum(FEATURE_KEYS),
  enabled: z.boolean(),
});

/**
 * Organization admin toggling one of their plan's features.
 *
 * The plan is the upper bound: a feature the plan does not include can never be
 * enabled here, even if a crafted request sends its key.
 */
export async function setMyFeatureAction(
  input: unknown
): Promise<FeatureActionResult> {
  const dict = await getDict();
  const session = await requireOperational();

  const parsed = toggleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.features.genericError };
  }

  const state = await getOrganizationFeatures(session.profile.organization_id);
  if (!state.planFeatures.includes(parsed.data.featureKey)) {
    return { ok: false, error: dict.plans.planFeaturesHint };
  }

  const service = createServiceClient();
  const { error } = await service.from("organization_features").upsert(
    {
      organization_id: session.profile.organization_id,
      feature_key: parsed.data.featureKey,
      enabled: parsed.data.enabled,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "organization_id,feature_key" }
  );

  if (error) {
    console.error("[features] toggle failed:", error);
    return { ok: false, error: dict.features.genericError };
  }

  revalidatePath("/admin/features");
  revalidatePath("/admin");
  revalidatePath("/branch");
  return { ok: true };
}
