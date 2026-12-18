import "server-only";

import { madToUsd } from "@/lib/billing/currency";
import {
  evaluateBillingState,
  type BillingEvaluation,
} from "@/lib/billing/state";
import { createServiceClient } from "@/lib/supabase/service";

export type BillingPlanSummary = {
  id: string;
  name: string;
  description: string | null;
  priceMad: number;
  priceUsd: number;
};

export type BillingPaymentHistoryRow = {
  id: string;
  planId: string;
  planName: string;
  status: "pending" | "completed" | "failed" | "refunded";
  amountMad: number;
  amountUsd: number;
  createdAt: string;
  completedAt: string | null;
  failureReason: string | null;
};

export type OrganizationBillingDetails = {
  organizationId: string;
  status: string;
  evaluation: BillingEvaluation;
  plan: BillingPlanSummary | null;
  pendingPlan: BillingPlanSummary | null;
  pendingEffectiveAt: string | null;
  trialEndsAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  graceEndsAt: string | null;
  payments: BillingPaymentHistoryRow[];
};

function summarizePlan(
  plan: { id: string; name: string; description: string | null; price: number } | null | undefined
): BillingPlanSummary | null {
  if (!plan) return null;
  const priceMad = Number(plan.price);
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    priceMad,
    priceUsd: madToUsd(priceMad),
  };
}

/** Billing snapshot + recent payment history for the tenant billing page. */
export async function getOrganizationBillingDetails(
  organizationId: string
): Promise<OrganizationBillingDetails | null> {
  const service = createServiceClient();

  const [orgResult, paymentsResult] = await Promise.all([
    service
      .from("organizations")
      .select(
        "id, subscription_status, plan_id, trial_ends_at, current_period_start, current_period_end, grace_ends_at, pending_plan_id, pending_plan_effective_at"
      )
      .eq("id", organizationId)
      .maybeSingle(),
    service
      .from("billing_payments")
      .select(
        "id, plan_id, status, amount_mad, amount_usd, created_at, completed_at, failure_reason"
      )
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (orgResult.error) {
    console.error("[billing] organization details lookup failed:", orgResult.error);
    return null;
  }
  if (!orgResult.data) return null;
  if (paymentsResult.error) {
    console.error("[billing] payment history lookup failed:", paymentsResult.error);
  }

  const org = orgResult.data;
  const planIds = [
    org.plan_id,
    org.pending_plan_id,
    ...(paymentsResult.data ?? []).map((payment) => payment.plan_id),
  ].filter((id): id is string => typeof id === "string" && id.length > 0);

  const uniquePlanIds = Array.from(new Set(planIds));
  const planById = new Map<string, BillingPlanSummary>();

  if (uniquePlanIds.length > 0) {
    const { data: plans, error: plansError } = await service
      .from("plans")
      .select("id, name, description, price")
      .in("id", uniquePlanIds);
    if (plansError) {
      console.error("[billing] plan lookup failed:", plansError);
    }
    for (const plan of plans ?? []) {
      planById.set(plan.id, summarizePlan(plan) as BillingPlanSummary);
    }
  }

  const evaluation = evaluateBillingState(org);
  const payments: BillingPaymentHistoryRow[] = (paymentsResult.data ?? []).map(
    (payment) => ({
      id: payment.id,
      planId: payment.plan_id,
      planName: planById.get(payment.plan_id)?.name ?? payment.plan_id,
      status: payment.status as BillingPaymentHistoryRow["status"],
      amountMad: Number(payment.amount_mad),
      amountUsd: Number(payment.amount_usd),
      createdAt: payment.created_at,
      completedAt: payment.completed_at,
      failureReason: payment.failure_reason,
    })
  );

  return {
    organizationId: org.id,
    status: org.subscription_status,
    evaluation,
    plan: org.plan_id ? (planById.get(org.plan_id) ?? null) : null,
    pendingPlan: org.pending_plan_id
      ? (planById.get(org.pending_plan_id) ?? null)
      : null,
    pendingEffectiveAt: org.pending_plan_effective_at,
    trialEndsAt: org.trial_ends_at,
    periodStart: org.current_period_start,
    periodEnd: org.current_period_end,
    graceEndsAt: org.grace_ends_at,
    payments,
  };
}
