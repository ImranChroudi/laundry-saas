import "server-only";

import { madToUsd } from "@/lib/billing/currency";
import { evaluateBillingState } from "@/lib/billing/state";
import { normalizeFeatures } from "@/lib/features";
import { createServiceClient } from "@/lib/supabase/service";
import type {
  AdminBillingAuditEntry,
  AdminBillingOrganization,
  AdminBillingPayment,
  PlanOverview,
  SuperAdminBillingData,
} from "./types";

function isMissingSchemaError(error: { code?: string } | null): boolean {
  return (
    !!error &&
    (error.code === "42P01" ||
      error.code === "42703" ||
      error.code === "PGRST205")
  );
}

/**
 * Cross-tenant billing snapshot for `/super-admin/billing` (service role;
 * callers must run requireSuperAdmin first).
 */
export async function getSuperAdminBillingData(): Promise<SuperAdminBillingData> {
  const service = createServiceClient();

  const [orgsResult, plansResult, paymentsResult, auditResult] =
    await Promise.all([
      service
        .from("organizations")
        .select(
          "id, name, slug, subscription_status, plan_id, trial_ends_at, current_period_start, current_period_end, grace_ends_at, pending_plan_id, pending_plan_effective_at, created_at"
        )
        .order("created_at", { ascending: true }),
      service
        .from("plans")
        .select(
          "id, name, description, price, currency, features, is_active, sort_order"
        )
        .order("sort_order", { ascending: true }),
      service
        .from("billing_payments")
        .select(
          "id, organization_id, plan_id, status, amount_mad, amount_usd, paypal_order_id, paypal_capture_id, created_at, completed_at, failure_reason"
        )
        .order("created_at", { ascending: false })
        .limit(100),
      service
        .from("billing_audit_log")
        .select(
          "id, organization_id, actor_role, action, metadata, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

  if (orgsResult.error) throw orgsResult.error;
  if (plansResult.error && !isMissingSchemaError(plansResult.error)) {
    throw plansResult.error;
  }
  if (paymentsResult.error && !isMissingSchemaError(paymentsResult.error)) {
    throw paymentsResult.error;
  }
  if (auditResult.error && !isMissingSchemaError(auditResult.error)) {
    throw auditResult.error;
  }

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
  const now = new Date();

  const orgs = orgsResult.data ?? [];
  const orgNameById = new Map(orgs.map((org) => [org.id, org.name]));

  const organizations: AdminBillingOrganization[] = orgs.map((org) => {
    const evaluation = evaluateBillingState(org, now);
    const plan = org.plan_id ? planById.get(org.plan_id) : undefined;
    const pendingPlan = org.pending_plan_id
      ? planById.get(org.pending_plan_id)
      : undefined;
    const priceMad = plan ? Number(plan.price) : null;
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      subscriptionStatus: org.subscription_status,
      phase: evaluation.phase,
      dueAt: evaluation.dueAt,
      graceEndsAt: evaluation.graceEndsAt,
      daysLeftInGrace: evaluation.daysLeftInGrace,
      planId: org.plan_id,
      planName: plan?.name ?? null,
      planPriceMad: priceMad,
      planPriceUsd: priceMad != null ? madToUsd(priceMad) : null,
      pendingPlanId: org.pending_plan_id,
      pendingPlanName: pendingPlan?.name ?? null,
      pendingEffectiveAt: org.pending_plan_effective_at,
      trialEndsAt: org.trial_ends_at,
      periodStart: org.current_period_start,
      periodEnd: org.current_period_end,
      createdAt: org.created_at,
    };
  });

  const payments: AdminBillingPayment[] = (paymentsResult.data ?? []).map(
    (payment) => ({
      id: payment.id,
      organizationId: payment.organization_id,
      organizationName:
        orgNameById.get(payment.organization_id) ??
        payment.organization_id.slice(0, 8),
      planId: payment.plan_id,
      planName: planById.get(payment.plan_id)?.name ?? payment.plan_id,
      status: payment.status as AdminBillingPayment["status"],
      amountMad: Number(payment.amount_mad),
      amountUsd: Number(payment.amount_usd),
      paypalOrderId: payment.paypal_order_id,
      paypalCaptureId: payment.paypal_capture_id,
      createdAt: payment.created_at,
      completedAt: payment.completed_at,
      failureReason: payment.failure_reason,
    })
  );

  const audit: AdminBillingAuditEntry[] = (auditResult.data ?? []).map(
    (entry) => ({
      id: entry.id,
      organizationId: entry.organization_id,
      organizationName: entry.organization_id
        ? (orgNameById.get(entry.organization_id) ??
          entry.organization_id.slice(0, 8))
        : null,
      actorRole: entry.actor_role,
      action: entry.action,
      createdAt: entry.created_at,
      metadata:
        entry.metadata && typeof entry.metadata === "object"
          ? (entry.metadata as Record<string, unknown>)
          : {},
    })
  );

  return { organizations, payments, audit, plans };
}
