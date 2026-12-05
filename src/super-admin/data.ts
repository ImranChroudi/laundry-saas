import "server-only";

import { ALL_FEATURES, normalizeFeatures } from "@/lib/features";
import { createServiceClient } from "@/lib/supabase/service";
import type {
  OrganizationOverview,
  PlanOverview,
  SuperAdminOverview,
  UserOverview,
} from "./types";

export type { OrganizationOverview, SuperAdminOverview, UserOverview };

/** True when the plans migration (0033) has not been applied yet. */
function isMissingSchemaError(error: { code?: string } | null): boolean {
  return (
    !!error &&
    (error.code === "42P01" ||
      error.code === "42703" ||
      error.code === "PGRST205")
  );
}

/**
 * Cross-tenant snapshot for the super admin dashboard.
 *
 * Uses the service-role client on purpose: a super admin must see every
 * organization and every profile, regardless of the caller's own tenant.
 * Callers must run `requireSuperAdmin()` first.
 */
export async function getSuperAdminOverview(): Promise<SuperAdminOverview> {
  const service = createServiceClient();

  const [
    organizationsResult,
    branchesResult,
    profilesResult,
    plansResult,
    featuresResult,
  ] = await Promise.all([
    service
      .from("organizations")
      .select("*")
      .order("created_at", { ascending: true }),
    service
      .from("branches")
      .select("id, organization_id, name")
      .order("name", { ascending: true }),
    service
      .from("profiles")
      .select(
        "id, full_name, email, role, is_active, organization_id, branch_id, created_at, last_login_at"
      )
      .order("created_at", { ascending: false }),
    // Tolerated before migration 0033 so the dashboard still renders.
    service
      .from("plans")
      .select(
        "id, name, description, price, currency, features, is_active, sort_order"
      )
      .order("sort_order", { ascending: true }),
    service
      .from("organization_features")
      .select("organization_id, feature_key, enabled"),
  ]);

  if (organizationsResult.error) throw organizationsResult.error;
  if (branchesResult.error) throw branchesResult.error;
  if (profilesResult.error) throw profilesResult.error;

  if (plansResult.error && !isMissingSchemaError(plansResult.error)) {
    throw plansResult.error;
  }
  if (
    featuresResult.error &&
    !isMissingSchemaError(featuresResult.error)
  ) {
    throw featuresResult.error;
  }

  const organizations = organizationsResult.data ?? [];
  const branches = branchesResult.data ?? [];
  const profiles = profilesResult.data ?? [];
  const plans: PlanOverview[] = (plansResult.data ?? []).map((plan) => ({
    id: plan.id,
    name: plan.name,
    description: plan.description,
    price: Number(plan.price),
    currency: plan.currency,
    features: normalizeFeatures(plan.features ?? []),
    isActive: plan.is_active,
    sortOrder: plan.sort_order,
  }));
  const planById = new Map(plans.map((plan) => [plan.id, plan]));

  const overridesByOrganization = new Map<string, Map<string, boolean>>();
  for (const row of featuresResult.data ?? []) {
    const map =
      overridesByOrganization.get(row.organization_id) ??
      new Map<string, boolean>();
    map.set(row.feature_key, row.enabled);
    overridesByOrganization.set(row.organization_id, map);
  }

  // Orders are the only potentially large table, so count them server-side
  // (head-only requests) instead of downloading every row.
  const orderCounts = await Promise.all(
    organizations.map(async (organization) => {
      const { count, error } = await service
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organization.id);
      if (error) throw error;
      return [organization.id, count ?? 0] as const;
    })
  );
  const ordersByOrganization = new Map(orderCounts);

  const branchNameById = new Map(
    branches.map((branch) => [branch.id, branch.name])
  );
  const organizationNameById = new Map(
    organizations.map((organization) => [organization.id, organization.name])
  );
  const branchCountByOrganization = new Map<string, number>();
  for (const branch of branches) {
    branchCountByOrganization.set(
      branch.organization_id,
      (branchCountByOrganization.get(branch.organization_id) ?? 0) + 1
    );
  }
  const userCountByOrganization = new Map<string, number>();
  for (const profile of profiles) {
    userCountByOrganization.set(
      profile.organization_id,
      (userCountByOrganization.get(profile.organization_id) ?? 0) + 1
    );
  }

  return {
    organizations: organizations.map((organization) => {
      const planId = organization.plan_id ?? null;
      const plan = planId ? planById.get(planId) : undefined;
      const planFeatures = plan?.features ?? [...ALL_FEATURES];
      const overrides = overridesByOrganization.get(organization.id);

      return {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        subscriptionStatus: organization.subscription_status,
        planId,
        planName: plan?.name ?? null,
        enabledFeatures: planFeatures.filter(
          (feature) => overrides?.get(feature) !== false
        ),
        createdAt: organization.created_at,
        branchCount: branchCountByOrganization.get(organization.id) ?? 0,
        userCount: userCountByOrganization.get(organization.id) ?? 0,
        orderCount: ordersByOrganization.get(organization.id) ?? 0,
      };
    }),
    users: profiles.map((profile) => ({
      id: profile.id,
      fullName: profile.full_name,
      email: profile.email,
      role: profile.role,
      isActive: profile.is_active,
      organizationId: profile.organization_id,
      organizationName:
        organizationNameById.get(profile.organization_id) ??
        profile.organization_id.slice(0, 8),
      branchId: profile.branch_id,
      branchName: profile.branch_id
        ? (branchNameById.get(profile.branch_id) ?? null)
        : null,
      createdAt: profile.created_at,
      lastLoginAt: profile.last_login_at,
    })),
    plans,
  };
}
