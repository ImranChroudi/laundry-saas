import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import {
  ALL_FEATURES,
  isFeatureKey,
  normalizeFeatures,
  type FeatureKey,
} from "@/lib/features";
import { ROLE } from "@/lib/auth/roles";
import {
  evaluateBillingState,
  type BillingOrgLike,
} from "@/lib/billing/state";
import { createServiceClient } from "@/lib/supabase/service";

export type OrganizationFeatureState = {
  /** Plan id, or null when the tenant has no plan (legacy). */
  planId: string | null;
  planName: string | null;
  /** Features included in the plan. */
  planFeatures: FeatureKey[];
  /**
   * Plan features that are active for the organization. Organization admins
   * can no longer toggle these; only a super admin can override them.
   */
  enabled: FeatureKey[];
  /**
   * False when the plan tables are not available yet (migration 0033 not
   * applied). In that mode every feature stays enabled so the app keeps
   * working instead of locking tenants out.
   */
  configured: boolean;
};

const LEGACY_STATE: OrganizationFeatureState = {
  planId: null,
  planName: null,
  planFeatures: [...ALL_FEATURES],
  enabled: [...ALL_FEATURES],
  configured: false,
};

function isMissingSchemaError(error: { code?: string } | null): boolean {
  // 42P01 = undefined_table, 42703 = undefined_column, PGRST205 = table not
  // found in the schema cache.
  return (
    !!error &&
    (error.code === "42P01" ||
      error.code === "42703" ||
      error.code === "PGRST205")
  );
}

/**
 * Resolve the effective feature set for an organization.
 *
 * Uses the service client because feature rows are platform configuration and
 * must not depend on the tenant's RLS. Cached per request so a layout and the
 * page it renders share one round-trip.
 */
export const getOrganizationFeatures = cache(
  async (organizationId: string): Promise<OrganizationFeatureState> => {
    const service = createServiceClient();

    const { data: organization, error: organizationError } = await service
      .from("organizations")
      .select(
        "plan_id, subscription_status, trial_ends_at, current_period_start, current_period_end, grace_ends_at, pending_plan_id, pending_plan_effective_at"
      )
      .eq("id", organizationId)
      .maybeSingle();

    if (organizationError) {
      if (!isMissingSchemaError(organizationError)) {
        console.error(
          "[features] organization plan lookup failed:",
          organizationError
        );
      }
      return LEGACY_STATE;
    }

    // A billing-blocked organization has no features, even if a caller forgot
    // to run the auth guard. Defense in depth on top of `guard.ts`.
    const billing = evaluateBillingState(
      (organization ?? { subscription_status: null }) as BillingOrgLike
    );
    if (billing.isBlocked) {
      return {
        ...LEGACY_STATE,
        planId: organization?.plan_id ?? null,
        planFeatures: [],
        enabled: [],
        configured: true,
      };
    }

    const planId = organization?.plan_id ?? null;
    if (!planId) {
      return {
        ...LEGACY_STATE,
        planFeatures: [],
        enabled: [],
        configured: true,
      };
    }

    const [planResult, overridesResult] = await Promise.all([
      service
        .from("plans")
        .select("id, name, features")
        .eq("id", planId)
        .maybeSingle(),
      service
        .from("organization_features")
        .select("feature_key, enabled")
        .eq("organization_id", organizationId),
    ]);

    if (planResult.error || !planResult.data) {
      if (planResult.error && !isMissingSchemaError(planResult.error)) {
        console.error("[features] plan lookup failed:", planResult.error);
      }
      // Fail closed on a missing plan row: a paid tenant must not silently
      // receive every feature when plan data is unavailable.
      console.error(
        `[features] organization ${organizationId} references unavailable plan ${planId}`
      );
      return {
        ...LEGACY_STATE,
        planId,
        planFeatures: [],
        enabled: [],
        configured: true,
      };
    }

    const planFeatures = normalizeFeatures(planResult.data.features ?? []);
    const overrides = new Map<string, boolean>();
    for (const row of overridesResult.data ?? []) {
      overrides.set(row.feature_key, row.enabled);
    }

    // A plan feature is enabled unless a super admin explicitly turned it off.
    // Features outside the plan are never enabled.
    const enabled = planFeatures.filter((key) => overrides.get(key) !== false);

    return {
      planId,
      planName: planResult.data.name,
      planFeatures,
      enabled,
      configured: true,
    };
  }
);

/** True when the organization may use `feature`. */
export async function hasFeature(
  organizationId: string,
  feature: FeatureKey
): Promise<boolean> {
  const state = await getOrganizationFeatures(organizationId);
  return state.enabled.includes(feature);
}

/**
 * Page/action guard. Super admins always pass. On failure the caller is sent
 * to `redirectTo` (the dashboard they belong to) with a flag the UI can read.
 */
export async function requireFeature(
  organizationId: string,
  feature: FeatureKey,
  options: { role?: string; redirectTo?: string } = {}
): Promise<void> {
  if (options.role === ROLE.SUPER_ADMIN) return;
  if (await hasFeature(organizationId, feature)) return;
  redirect(
    `${options.redirectTo ?? "/admin"}?error=feature_disabled&feature=${feature}`
  );
}

/** Enabled keys for a session, with the super-admin bypass applied. */
export async function getEnabledFeatures(
  organizationId: string,
  role?: string
): Promise<FeatureKey[]> {
  if (role === ROLE.SUPER_ADMIN) return [...ALL_FEATURES];
  return (await getOrganizationFeatures(organizationId)).enabled;
}

export { isFeatureKey };
