import "server-only";

import { createServiceClient } from "@/lib/supabase/service";
import type { Database, Json } from "@/types/database";

import {
  BILLING_CURRENCY,
  usdAmountMatches,
} from "./currency";
import {
  BLOCKED_STATUSES,
  desiredStoredStatus,
  evaluateBillingState,
  type BillingOrgLike,
} from "./state";
import {
  getPaypalOrder,
  type PaypalOrder,
} from "./paypal";

type PaymentRow = Database["public"]["Tables"]["billing_payments"]["Row"];
type OrganizationRow = Database["public"]["Tables"]["organizations"]["Row"];

export type BillingAuditInput = {
  organizationId: string | null;
  actorProfileId: string | null;
  actorRole: string;
  action: string;
  before?: Json | null;
  after?: Json | null;
  metadata?: Json;
};

/** Append one row to the billing audit trail. Never throws to callers. */
export async function writeBillingAudit(
  entry: BillingAuditInput,
  client = createServiceClient()
): Promise<void> {
  const { error } = await client.from("billing_audit_log").insert({
    organization_id: entry.organizationId,
    actor_profile_id: entry.actorProfileId,
    actor_role: entry.actorRole,
    action: entry.action,
    before: entry.before ?? null,
    after: entry.after ?? null,
    metadata: entry.metadata ?? {},
  });
  if (error) {
    console.error("[billing] audit insert failed:", error);
  }
}

export type OrderVerification =
  | {
      ok: true;
      captureId: string;
      payerId: string | null;
      paypalStatus: string;
    }
  | { ok: false; reason: string };

/**
 * Verify a PayPal order against the locally stored payment before accepting
 * it. Never trust the browser redirect: the amount, currency, custom_id and
 * capture status all have to match what the server created.
 */
export function verifyPaypalOrderForPayment(
  order: PaypalOrder,
  payment: Pick<PaymentRow, "id" | "amount_usd">
): OrderVerification {
  if (!order || typeof order !== "object") {
    return { ok: false, reason: "invalid_order" };
  }
  if (order.status !== "COMPLETED") {
    return { ok: false, reason: "order_not_completed" };
  }

  const units = Array.isArray(order.purchase_units) ? order.purchase_units : [];
  const unit = units.find((candidate) => candidate.custom_id === payment.id);
  if (!unit) {
    return { ok: false, reason: "custom_id_mismatch" };
  }
  if (unit.amount?.currency_code !== BILLING_CURRENCY) {
    return { ok: false, reason: "currency_mismatch" };
  }
  if (!usdAmountMatches(Number(payment.amount_usd), unit.amount?.value)) {
    return { ok: false, reason: "amount_mismatch" };
  }

  const captures = Array.isArray(unit.payments?.captures)
    ? unit.payments.captures
    : [];
  const capture = captures.find((candidate) => candidate.status === "COMPLETED");
  if (!capture || !capture.id) {
    return { ok: false, reason: "capture_not_completed" };
  }
  if (capture.amount?.currency_code !== BILLING_CURRENCY) {
    return { ok: false, reason: "capture_currency_mismatch" };
  }
  if (!usdAmountMatches(Number(payment.amount_usd), capture.amount?.value)) {
    return { ok: false, reason: "capture_amount_mismatch" };
  }

  return {
    ok: true,
    captureId: capture.id,
    payerId: order.payer?.payer_id ?? null,
    paypalStatus: capture.status ?? "COMPLETED",
  };
}

export type CompletePaymentResult =
  | {
      ok: true;
      alreadyCompleted: boolean;
      organizationId: string;
      paymentId?: string;
      planId?: string;
      periodStart?: string;
      periodEnd?: string;
    }
  | { ok: false; reason: string };

/**
 * Complete a payment through the row-locked Postgres function. Safe to call
 * from both the capture action and the webhook handler: the function locks
 * the payment row and returns `alreadyCompleted: true` on replays.
 */
export async function completeBillingPayment(args: {
  paymentId: string;
  captureId: string;
  payerId?: string | null;
  paypalStatus?: string | null;
  auditActor?: string | null;
}): Promise<CompletePaymentResult> {
  const service = createServiceClient();
  const { data, error } = await service.rpc("complete_billing_payment", {
    p_payment_id: args.paymentId,
    p_capture_id: args.captureId,
    p_payer_id: args.payerId ?? null,
    p_paypal_status: args.paypalStatus ?? "COMPLETED",
    p_audit_actor: args.auditActor ?? null,
  });

  if (error) {
    console.error("[billing] complete_billing_payment failed:", error);
    return { ok: false, reason: "rpc_failed" };
  }

  const result = (data ?? {}) as Record<string, unknown>;
  if (result.ok !== true) {
    return {
      ok: false,
      reason: typeof result.reason === "string" ? result.reason : "rpc_rejected",
    };
  }

  return {
    ok: true,
    alreadyCompleted: result.alreadyCompleted === true,
    organizationId: String(result.organizationId ?? ""),
    paymentId: typeof result.paymentId === "string" ? result.paymentId : undefined,
    planId: typeof result.planId === "string" ? result.planId : undefined,
    periodStart:
      typeof result.periodStart === "string" ? result.periodStart : undefined,
    periodEnd: typeof result.periodEnd === "string" ? result.periodEnd : undefined,
  };
}

/** Mark a pending payment attempt as failed without touching the org. */
export async function recordPaymentFailure(
  paymentId: string,
  reason: string
): Promise<void> {
  const service = createServiceClient();
  const { error } = await service
    .from("billing_payments")
    .update({
      status: "failed",
      failure_reason: reason.slice(0, 500),
      paypal_status: "FAILED",
    })
    .eq("id", paymentId)
    .eq("status", "pending");
  if (error) {
    console.error("[billing] failed to mark payment failed:", error);
  }
}

export type LifecycleSyncResult = {
  checked: number;
  markedPastDue: number;
  markedUnpaid: number;
  downgradesApplied: number;
  failed: number;
};

/**
 * Move organizations through the time-based lifecycle and apply scheduled
 * downgrades. Called by the cron route; access checks do not depend on it
 * because `evaluateBillingState` is derived from timestamps on every request.
 */
export async function syncBillingLifecycle(
  now: Date = new Date()
): Promise<LifecycleSyncResult> {
  const service = createServiceClient();
  const result: LifecycleSyncResult = {
    checked: 0,
    markedPastDue: 0,
    markedUnpaid: 0,
    downgradesApplied: 0,
    failed: 0,
  };

  const { data: organizations, error } = await service
    .from("organizations")
    .select(
      "id, subscription_status, plan_id, trial_ends_at, current_period_start, current_period_end, grace_ends_at, pending_plan_id, pending_plan_effective_at"
    );

  if (error) {
    console.error("[billing] lifecycle lookup failed:", error);
    throw error;
  }

  for (const org of organizations ?? []) {
    result.checked++;
    const patch: Partial<OrganizationRow> = {};

    const status = org.subscription_status ?? "";

    const pendingEffectiveAt = org.pending_plan_effective_at
      ? new Date(org.pending_plan_effective_at)
      : null;
    const downgradeDue =
      !!org.pending_plan_id &&
      !!pendingEffectiveAt &&
      !Number.isNaN(pendingEffectiveAt.getTime()) &&
      pendingEffectiveAt.getTime() <= now.getTime();

    if (downgradeDue) {
      if (org.pending_plan_id !== org.plan_id) {
        patch.plan_id = org.pending_plan_id ?? null;
      }
      patch.pending_plan_id = null;
      patch.pending_plan_effective_at = null;
    }

    if (!BLOCKED_STATUSES.has(status)) {
      const evaluation = evaluateBillingState(org as BillingOrgLike, now);
      const desired = desiredStoredStatus(evaluation);

      if (
        desired &&
        desired !== status &&
        ((status === "active" || status === "trialing" || status === "past_due") &&
          (desired === "past_due" || desired === "unpaid"))
      ) {
        patch.subscription_status = desired;
        if (desired === "past_due" && !org.grace_ends_at && evaluation.graceEndsAt) {
          patch.grace_ends_at = evaluation.graceEndsAt;
        }
      }
    }

    if (Object.keys(patch).length === 0) continue;

    const { error: updateError } = await service
      .from("organizations")
      .update(patch)
      .eq("id", org.id);

    if (updateError) {
      result.failed++;
      console.error(`[billing] lifecycle update failed for ${org.id}:`, updateError);
      continue;
    }

    if (patch.subscription_status === "past_due") result.markedPastDue++;
    if (patch.subscription_status === "unpaid") result.markedUnpaid++;

    if (downgradeDue) {
      result.downgradesApplied++;
      await writeBillingAudit(
        {
          organizationId: org.id,
          actorProfileId: null,
          actorRole: "system",
          action: "plan.downgrade_applied",
          before: { plan_id: org.plan_id, pending_plan_id: org.pending_plan_id },
          after: { plan_id: patch.plan_id ?? org.plan_id, pending_plan_id: null },
        },
        service
      );
    }
    if (
      patch.subscription_status === "past_due" ||
      patch.subscription_status === "unpaid"
    ) {
      await writeBillingAudit(
        {
          organizationId: org.id,
          actorProfileId: null,
          actorRole: "system",
          action: `subscription.${patch.subscription_status}`,
          before: { subscription_status: org.subscription_status, grace_ends_at: org.grace_ends_at },
          after: {
            subscription_status: patch.subscription_status,
            grace_ends_at: patch.grace_ends_at ?? org.grace_ends_at,
          },
        },
        service
      );
    }
  }

  return result;
}

export type ReconcileResult = {
  checked: number;
  completed: number;
  failed: number;
};

/**
 * Safety net for missed webhooks: check pending orders older than 15 minutes
 * directly with PayPal and complete any that are already captured.
 */
export async function reconcilePendingPayments(
  now: Date = new Date()
): Promise<ReconcileResult> {
  const service = createServiceClient();
  const result: ReconcileResult = { checked: 0, completed: 0, failed: 0 };
  const cutoff = new Date(now.getTime() - 15 * 60 * 1000).toISOString();

  const { data: payments, error } = await service
    .from("billing_payments")
    .select("id, amount_usd, paypal_order_id, status")
    .eq("status", "pending")
    .not("paypal_order_id", "is", null)
    .lt("created_at", cutoff)
    .limit(25);

  if (error) {
    console.error("[billing] reconcile lookup failed:", error);
    throw error;
  }

  for (const payment of payments ?? []) {
    if (!payment.paypal_order_id) continue;
    result.checked++;
    try {
      const order = await getPaypalOrder(payment.paypal_order_id);
      const verification = verifyPaypalOrderForPayment(order, payment);
      if (verification.ok) {
        const completion = await completeBillingPayment({
          paymentId: payment.id,
          captureId: verification.captureId,
          payerId: verification.payerId,
          paypalStatus: verification.paypalStatus,
          auditActor: null,
        });
        if (completion.ok) result.completed++;
        else result.failed++;
      } else if ((order.status ?? "").toUpperCase() === "VOIDED") {
        await recordPaymentFailure(payment.id, verification.reason);
        result.failed++;
      }
    } catch (error) {
      result.failed++;
      console.error(`[billing] reconcile failed for payment ${payment.id}:`, error);
    }
  }

  return result;
}
