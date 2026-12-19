"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import {
  MAD_PER_USD,
  madToUsd,
  toPaypalAmount,
} from "@/lib/billing/currency";
import {
  capturePaypalOrder,
  createPaypalOrder,
  getPaypalOrder,
  PaypalApiError,
  type PaypalOrder,
} from "@/lib/billing/paypal";
import {
  completeBillingPayment,
  recordPaymentFailure,
  verifyPaypalOrderForPayment,
  writeBillingAudit,
} from "@/lib/billing/service";
import { evaluateBillingState, paymentDue } from "@/lib/billing/state";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createServiceClient } from "@/lib/supabase/service";

export type CreatePaypalOrderResult =
  | {
      ok: true;
      orderId: string;
      paymentId: string;
      amountUsd: number;
      planName: string;
    }
  | { ok: false; error: string };

export type CapturePaypalOrderResult =
  | { ok: true; alreadyCompleted: boolean }
  | { ok: false; error: string };

export type PlanChangeResult = { ok: true } | { ok: false; error: string };

const createOrderSchema = z.object({
  planId: z.string().trim().min(1).max(80).optional(),
  // `card` prepares the order for PayPal's embedded card fields; `paypal`
  // (default) is the wallet button.
  method: z.enum(["paypal", "card"]).optional(),
});

const captureOrderSchema = z.object({
  orderId: z.string().trim().min(1).max(120),
});

const planIdSchema = z.object({
  planId: z.string().trim().min(1).max(80),
});

const MANUAL_BLOCKED = new Set(["paused", "canceled", "incomplete", "incomplete_expired"]);

type OrgBillingRecord = {
  id: string;
  plan_id: string | null;
  subscription_status: string;
  trial_ends_at: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  grace_ends_at: string | null;
  pending_plan_id: string | null;
  pending_plan_effective_at: string | null;
};

const ORG_BILLING_COLUMNS =
  "id, plan_id, subscription_status, trial_ends_at, current_period_start, current_period_end, grace_ends_at, pending_plan_id, pending_plan_effective_at";

/**
 * Public origin used for PayPal's 3DS return/cancel URLs. `APP_URL` wins; in
 * deployments where it is unset we fall back to the incoming request host.
 */
async function resolveAppOrigin(): Promise<string | null> {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  try {
    const requestHeaders = await headers();
    const host = (
      requestHeaders.get("x-forwarded-host") ??
      requestHeaders.get("host") ??
      ""
    )
      .split(",")[0]
      .trim();
    if (!host) return null;
    const proto = (
      requestHeaders.get("x-forwarded-proto") ??
      (host.startsWith("localhost") || host.startsWith("127.0.0.1")
        ? "http"
        : "https")
    )
      .split(",")[0]
      .trim();
    return `${proto}://${host}`;
  } catch {
    // Not in a request scope (tests): omit the URLs rather than guess.
    return null;
  }
}

async function loadOrganization(
  organizationId: string
): Promise<{ org: OrgBillingRecord | null; error: boolean }> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("organizations")
    .select(ORG_BILLING_COLUMNS)
    .eq("id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("[billing] organization lookup failed:", error);
    return { org: null, error: true };
  }
  return { org: (data as OrgBillingRecord | null) ?? null, error: false };
}

async function loadPlan(planId: string) {
  const service = createServiceClient();
  const { data, error } = await service
    .from("plans")
    .select("id, name, price, currency, is_active")
    .eq("id", planId)
    .maybeSingle();
  if (error) {
    console.error("[billing] plan lookup failed:", error);
    return null;
  }
  return data ?? null;
}

function notifyBillingChanged(): void {
  revalidatePath("/admin");
  revalidatePath("/admin/billing");
  revalidatePath("/admin/upgrade");
  revalidatePath("/admin/features");
  revalidatePath("/super-admin");
  revalidatePath("/super-admin/billing");
  revalidatePath("/super-admin/organizations");
}

/**
 * Create a one-time PayPal order for the tenant's next monthly payment or a
 * self-service upgrade. Only the organization admin (`admin`) can pay; the
 * amount is computed server-side from the plan row and never trusted from
 * the browser.
 */
export async function createPaypalOrderAction(
  input: unknown
): Promise<CreatePaypalOrderResult> {
  const dict = await getDict();
  const session = await requireAdmin({ allowBillingBlocked: true });
  if (session.profile.role !== ROLE.ADMIN) {
    return { ok: false, error: dict.billing.notAllowed };
  }

  const parsed = createOrderSchema.safeParse(input ?? {});
  if (!parsed.success) {
    return { ok: false, error: dict.billing.genericError };
  }

  const method = parsed.data.method ?? "paypal";

  const { org, error: orgError } = await loadOrganization(
    session.profile.organization_id
  );
  if (orgError || !org) {
    return { ok: false, error: dict.billing.genericError };
  }

  if (MANUAL_BLOCKED.has(org.subscription_status ?? "")) {
    return { ok: false, error: dict.billing.accountPaused };
  }

  const evaluation = evaluateBillingState(org);
  const currentPlan = org.plan_id ? await loadPlan(org.plan_id) : null;
  const now = new Date();

  // Pick the target plan: an explicit planId is an upgrade (must cost more);
  // otherwise renew/pay the effective plan for the due period.
  let targetPlan = currentPlan;
  let isUpgrade = false;

  if (parsed.data.planId && parsed.data.planId !== org.plan_id) {
    const requested = await loadPlan(parsed.data.planId);
    if (!requested || !requested.is_active || requested.currency !== "MAD") {
      return { ok: false, error: dict.billing.planUnavailable };
    }
    const currentPrice = Number(currentPlan?.price ?? 0);
    if (Number(requested.price) <= currentPrice) {
      return { ok: false, error: dict.billing.downgradeNotAllowed };
    }
    targetPlan = requested;
    isUpgrade = true;
  } else if (!targetPlan) {
    return { ok: false, error: dict.billing.planUnavailable };
  } else {
    // A scheduled downgrade that is already effective is the plan to renew.
    if (org.pending_plan_id && org.pending_plan_effective_at) {
      const effectiveAt = new Date(org.pending_plan_effective_at);
      if (!Number.isNaN(effectiveAt.getTime()) && effectiveAt.getTime() <= now.getTime()) {
        const pending = await loadPlan(org.pending_plan_id);
        if (pending && pending.is_active && pending.currency === "MAD") {
          targetPlan = pending;
        }
      }
    }
  }

  if (!targetPlan || !targetPlan.is_active || targetPlan.currency !== "MAD") {
    return { ok: false, error: dict.billing.planUnavailable };
  }

  if (!isUpgrade && !paymentDue(evaluation)) {
    // Not due yet: do not take money early for the same plan. Upgrades are
    // immediate (D11) and always allowed. Grace/blocked are due now.
    return { ok: false, error: dict.billing.notDueYet };
  }

  const amountMad = Number(targetPlan.price);
  const amountUsd = madToUsd(amountMad);
  if (!(amountUsd > 0)) {
    return { ok: false, error: dict.billing.planUnavailable };
  }

  const service = createServiceClient();

  // Reuse a very recent pending order for the same plan/amount so double
  // clicks or reopened popups do not create multiple PayPal orders.
  const reuseCutoff = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
  const { data: pendingExisting } = await service
    .from("billing_payments")
    .select("id, paypal_order_id, amount_usd, plan_id")
    .eq("organization_id", org.id)
    .eq("plan_id", targetPlan.id)
    .eq("status", "pending")
    .eq("payment_method", method)
    .not("paypal_order_id", "is", null)
    .gte("created_at", reuseCutoff)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (
    pendingExisting?.paypal_order_id &&
    Number(pendingExisting.amount_usd) === amountUsd
  ) {
    return {
      ok: true,
      orderId: pendingExisting.paypal_order_id,
      paymentId: pendingExisting.id,
      amountUsd,
      planName: targetPlan.name,
    };
  }

  const { data: inserted, error: insertError } = await service
    .from("billing_payments")
    .insert({
      organization_id: org.id,
      plan_id: targetPlan.id,
      status: "pending",
      payment_method: method,
      amount_mad: amountMad,
      amount_usd: amountUsd,
      fx_rate: MAD_PER_USD,
      created_by: session.profile.id,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    console.error("[billing] payment insert failed:", insertError);
    return { ok: false, error: dict.billing.genericError };
  }

  const origin = method === "card" ? await resolveAppOrigin() : null;

  let order: PaypalOrder;
  try {
    order = await createPaypalOrder({
      amountValue: toPaypalAmount(amountUsd),
      customId: inserted.id,
      description: `${targetPlan.name} — monthly subscription`,
      requestId: inserted.id,
      ...(method === "card"
        ? {
            paymentSource: "card" as const,
            ...(origin
              ? {
                  returnUrl: `${origin}/admin/billing`,
                  cancelUrl: `${origin}/admin/billing`,
                }
              : {}),
          }
        : {}),
    });
  } catch (error) {
    console.error("[billing] PayPal create order failed:", error);
    await recordPaymentFailure(inserted.id, "paypal_create_order_failed");
    return { ok: false, error: dict.billing.paymentFailed };
  }

  if (!order?.id) {
    await recordPaymentFailure(inserted.id, "paypal_order_missing_id");
    return { ok: false, error: dict.billing.paymentFailed };
  }

  const { error: orderUpdateError } = await service
    .from("billing_payments")
    .update({ paypal_order_id: order.id, paypal_status: order.status ?? "CREATED" })
    .eq("id", inserted.id);

  if (orderUpdateError) {
    console.error("[billing] storing PayPal order id failed:", orderUpdateError);
    await recordPaymentFailure(inserted.id, "paypal_order_id_store_failed");
    return { ok: false, error: dict.billing.paymentFailed };
  }

  await writeBillingAudit({
    organizationId: org.id,
    actorProfileId: session.profile.id,
    actorRole: session.profile.role,
    action: isUpgrade ? "plan.upgrade_checkout_started" : "payment.checkout_started",
    before: { plan_id: org.plan_id, subscription_status: org.subscription_status },
    after: { plan_id: targetPlan.id, amount_usd: amountUsd, amount_mad: amountMad },
    metadata: {
      payment_id: inserted.id,
      paypal_order_id: order.id,
      payment_method: method,
    },
  });

  return {
    ok: true,
    orderId: order.id,
    paymentId: inserted.id,
    amountUsd,
    planName: targetPlan.name,
  };
}

/**
 * Capture and verify a PayPal order, then complete the payment through the
 * idempotent RPC. The browser only supplies the order id; amount, currency,
 * custom_id and status are checked against PayPal's response.
 */
export async function capturePaypalOrderAction(
  input: unknown
): Promise<CapturePaypalOrderResult> {
  const dict = await getDict();
  const session = await requireAdmin({ allowBillingBlocked: true });
  if (session.profile.role !== ROLE.ADMIN) {
    return { ok: false, error: dict.billing.notAllowed };
  }

  const parsed = captureOrderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.billing.genericError };
  }

  const service = createServiceClient();
  const { data: payment, error: lookupError } = await service
    .from("billing_payments")
    .select("id, organization_id, plan_id, status, amount_usd, amount_mad, fx_rate")
    .eq("paypal_order_id", parsed.data.orderId)
    .eq("organization_id", session.profile.organization_id)
    .maybeSingle();

  if (lookupError || !payment) {
    return { ok: false, error: dict.billing.paymentFailed };
  }
  if (payment.status === "completed") {
    return { ok: true, alreadyCompleted: true };
  }
  if (payment.status !== "pending") {
    return { ok: false, error: dict.billing.paymentFailed };
  }

  let order: PaypalOrder | null = null;
  try {
    order = await capturePaypalOrder(parsed.data.orderId, {
      requestId: payment.id,
    });
  } catch (error) {
    console.error("[billing] PayPal capture failed:", error);
    // The order may already have been captured (webhook race or retry).
    try {
      const fetched = await getPaypalOrder(parsed.data.orderId);
      if (fetched?.status === "COMPLETED") {
        order = fetched;
      }
    } catch {
      // ignore: handled below
    }
    if (!order) {
      if (error instanceof PaypalApiError) {
        await recordPaymentFailure(payment.id, "paypal_capture_failed");
      }
      return { ok: false, error: dict.billing.paymentFailed };
    }
  }

  const verification = verifyPaypalOrderForPayment(order, payment);
  if (!verification.ok) {
    console.error(
      `[billing] PayPal order verification failed for payment ${payment.id}: ${verification.reason}`
    );
    await recordPaymentFailure(payment.id, verification.reason);
    return { ok: false, error: dict.billing.paymentFailed };
  }

  const completion = await completeBillingPayment({
    paymentId: payment.id,
    captureId: verification.captureId,
    payerId: verification.payerId,
    paypalStatus: verification.paypalStatus,
    auditActor: session.profile.id,
  });

  if (!completion.ok) {
    console.error(
      `[billing] completion rejected for payment ${payment.id}: ${completion.reason}`
    );
    return { ok: false, error: dict.billing.paymentFailed };
  }

  notifyBillingChanged();
  return { ok: true, alreadyCompleted: completion.alreadyCompleted };
}

/**
 * Schedule a self-service downgrade at the end of the current paid period
 * (or end of trial). Downgrades are never immediate while a period is paid;
 * blocked organizations get the downgrade applied right away.
 */
export async function schedulePlanDowngradeAction(
  input: unknown
): Promise<PlanChangeResult> {
  const dict = await getDict();
  const session = await requireAdmin({ allowBillingBlocked: true });
  if (session.profile.role !== ROLE.ADMIN) {
    return { ok: false, error: dict.billing.notAllowed };
  }

  const parsed = planIdSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.billing.genericError };
  }

  const { org, error: orgError } = await loadOrganization(
    session.profile.organization_id
  );
  if (orgError || !org) {
    return { ok: false, error: dict.billing.genericError };
  }
  if (MANUAL_BLOCKED.has(org.subscription_status ?? "")) {
    return { ok: false, error: dict.billing.accountPaused };
  }

  const target = await loadPlan(parsed.data.planId);
  if (!target || !target.is_active || target.currency !== "MAD") {
    return { ok: false, error: dict.billing.planUnavailable };
  }
  if (target.id === org.plan_id) {
    return { ok: false, error: dict.billing.downgradeNotAllowed };
  }

  const currentPrice = Number((await loadPlan(org.plan_id ?? ""))?.price ?? 0);
  if (Number(target.price) >= currentPrice) {
    return { ok: false, error: dict.billing.downgradeNotAllowed };
  }

  const now = new Date();
  const effectiveSource = org.current_period_end ?? org.trial_ends_at;
  const effectiveAt = effectiveSource ? new Date(effectiveSource) : null;
  const service = createServiceClient();

  if (!effectiveAt || Number.isNaN(effectiveAt.getTime()) || effectiveAt.getTime() <= now.getTime()) {
    // No active paid/trial period left: apply immediately.
    const { error: updateError } = await service
      .from("organizations")
      .update({
        plan_id: target.id,
        pending_plan_id: null,
        pending_plan_effective_at: null,
      })
      .eq("id", org.id);
    if (updateError) {
      console.error("[billing] immediate downgrade failed:", updateError);
      return { ok: false, error: dict.billing.genericError };
    }
    await writeBillingAudit({
      organizationId: org.id,
      actorProfileId: session.profile.id,
      actorRole: session.profile.role,
      action: "plan.downgrade_applied",
      before: { plan_id: org.plan_id },
      after: { plan_id: target.id },
      metadata: { immediate: true },
    });
  } else {
    const { error: updateError } = await service
      .from("organizations")
      .update({
        pending_plan_id: target.id,
        pending_plan_effective_at: effectiveAt.toISOString(),
      })
      .eq("id", org.id);
    if (updateError) {
      console.error("[billing] schedule downgrade failed:", updateError);
      return { ok: false, error: dict.billing.genericError };
    }
    await writeBillingAudit({
      organizationId: org.id,
      actorProfileId: session.profile.id,
      actorRole: session.profile.role,
      action: "plan.downgrade_scheduled",
      before: { pending_plan_id: org.pending_plan_id },
      after: {
        pending_plan_id: target.id,
        pending_plan_effective_at: effectiveAt.toISOString(),
      },
      metadata: { plan_id: target.id },
    });
  }

  notifyBillingChanged();
  return { ok: true };
}

/** Cancel a scheduled downgrade before its effective date. */
export async function cancelScheduledPlanChangeAction(): Promise<PlanChangeResult> {
  const dict = await getDict();
  const session = await requireAdmin({ allowBillingBlocked: true });
  if (session.profile.role !== ROLE.ADMIN) {
    return { ok: false, error: dict.billing.notAllowed };
  }

  const { org, error } = await loadOrganization(session.profile.organization_id);
  if (error || !org) {
    return { ok: false, error: dict.billing.genericError };
  }
  if (!org.pending_plan_id) {
    return { ok: true };
  }

  const service = createServiceClient();
  const { error: updateError } = await service
    .from("organizations")
    .update({ pending_plan_id: null, pending_plan_effective_at: null })
    .eq("id", org.id);

  if (updateError) {
    console.error("[billing] cancel scheduled downgrade failed:", updateError);
    return { ok: false, error: dict.billing.genericError };
  }

  await writeBillingAudit({
    organizationId: org.id,
    actorProfileId: session.profile.id,
    actorRole: session.profile.role,
    action: "plan.downgrade_cancelled",
    before: {
      pending_plan_id: org.pending_plan_id,
      pending_plan_effective_at: org.pending_plan_effective_at,
    },
    after: { pending_plan_id: null, pending_plan_effective_at: null },
  });

  notifyBillingChanged();
  return { ok: true };
}
