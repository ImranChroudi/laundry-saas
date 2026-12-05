import "server-only";

import { normalizeFeatures } from "@/lib/features";
import { createServiceClient } from "@/lib/supabase/service";
import type { PlanOverview } from "./types";

/**
 * Plans for the super-admin plan editor. Returns an empty list when the
 * migration has not been applied yet, so the page can show a setup hint.
 */
export async function getPlans(): Promise<PlanOverview[]> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("plans")
    .select(
      "id, name, description, price, currency, features, is_active, sort_order"
    )
    .order("sort_order", { ascending: true });

  if (error) {
    // 42P01 / PGRST205: table missing (migration 0033 not applied).
    if (error.code !== "42P01" && error.code !== "PGRST205") {
      console.error("[plans] list failed:", error);
    }
    return [];
  }

  return (data ?? []).map((plan) => ({
    id: plan.id,
    name: plan.name,
    description: plan.description,
    price: Number(plan.price),
    currency: plan.currency,
    features: normalizeFeatures(plan.features ?? []),
    isActive: plan.is_active,
    sortOrder: plan.sort_order,
  }));
}
