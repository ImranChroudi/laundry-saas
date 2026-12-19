import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  cancelScheduledPlanChangeAction,
  capturePaypalOrderAction,
  createPaypalOrderAction,
  schedulePlanDowngradeAction,
} from "@/actions/billing";
import {
  capturePaypalOrder,
  createPaypalOrder,
  getPaypalOrder,
  type PaypalOrder,
} from "@/lib/billing/paypal";
import { extendTrialAction } from "@/super-admin/actions/billing";

import { FakeDb } from "../helpers/fake-supabase";
import {
  ORGANIZATION_ID,
  USER_ID,
  dict,
  mockFns,
  resetHarness,
} from "../helpers/harness";

vi.mock("next/cache", async () => {
  const { mockFns } = await import("../helpers/harness");
  return { revalidatePath: mockFns.revalidatePath };
});

vi.mock("@/lib/auth/guard", async () => {
  const { mockFns } = await import("../helpers/harness");
  return {
    requireAdmin: mockFns.requireAdmin,
    requireSuperAdmin: mockFns.requireSuperAdmin,
  };
});

vi.mock("@/lib/supabase/service", async () => {
  const { mockFns } = await import("../helpers/harness");
  return { createServiceClient: mockFns.createServiceClient };
});

vi.mock("@/lib/i18n/get-dictionary", async () => {
  const { dictionaries } = await import("@/lib/i18n/dictionaries");
  return { getDict: async () => dictionaries.ar };
});

vi.mock("@/lib/billing/paypal", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/paypal")>();
  return {
    ...actual,
    createPaypalOrder: vi.fn(),
    capturePaypalOrder: vi.fn(),
    getPaypalOrder: vi.fn(),
  };
});

const PAYMENT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DAY = 24 * 60 * 60 * 1000;

function isoFromNow(days: number): string {
  return new Date(Date.now() + days * DAY).toISOString();
}

function adminSession(role = "admin") {
  return {
    user: { id: USER_ID, email: "admin@example.com" },
    profile: {
      id: USER_ID,
      role,
      full_name: "Admin",
      is_active: true,
      organization_id: ORGANIZATION_ID,
    },
    access: { branchScope: { branchIds: [], isGlobal: false } },
    billing: { phase: "active", allowsAccess: true, isGrace: false, isBlocked: false },
  };
}

const STARTER = {
  id: "starter",
  name: "Starter",
  price: 199,
  currency: "MAD",
  is_active: true,
};
const BUSINESS = {
  id: "business",
  name: "Business",
  price: 399,
  currency: "MAD",
  is_active: true,
};
const BASIC = {
  id: "basic",
  name: "Basic",
  price: 99,
  currency: "MAD",
  is_active: true,
};

function makeOrg(overrides: Record<string, unknown> = {}) {
  return {
    id: ORGANIZATION_ID,
    plan_id: STARTER.id,
    subscription_status: "active",
    trial_ends_at: null,
    current_period_start: isoFromNow(-10),
    current_period_end: isoFromNow(20),
    grace_ends_at: isoFromNow(25),
    pending_plan_id: null,
    pending_plan_effective_at: null,
    ...overrides,
  };
}

function makePayment(overrides: Record<string, unknown> = {}) {
  return {
    id: PAYMENT_ID,
    organization_id: ORGANIZATION_ID,
    plan_id: STARTER.id,
    status: "pending",
    amount_mad: 199,
    amount_usd: 19.9,
    fx_rate: 10,
    ...overrides,
  };
}

function completedOrder(amountValue = "19.90"): PaypalOrder {
  return {
    id: "PAYPAL-ORDER-1",
    status: "COMPLETED",
    purchase_units: [
      {
        custom_id: PAYMENT_ID,
        amount: { currency_code: "USD", value: amountValue },
        payments: {
          captures: [
            {
              id: "CAPTURE-1",
              status: "COMPLETED",
              amount: { currency_code: "USD", value: amountValue },
            },
          ],
        },
      },
    ],
    payer: { payer_id: "PAYER-1" },
  };
}

describe("billing actions", () => {
  let db: FakeDb;

  beforeEach(() => {
    db = resetHarness();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockFns.requireAdmin.mockResolvedValue(adminSession("admin"));
    mockFns.requireSuperAdmin.mockResolvedValue(adminSession("super_admin"));
    vi.mocked(createPaypalOrder).mockResolvedValue({
      id: "PAYPAL-ORDER-1",
      status: "CREATED",
    });
    vi.mocked(capturePaypalOrder).mockResolvedValue(completedOrder());
    vi.mocked(getPaypalOrder).mockResolvedValue(completedOrder());
  });

  describe("authorization", () => {
    it("rejects non-admin roles on every tenant billing action", async () => {
      mockFns.requireAdmin.mockResolvedValue(adminSession("accountant"));

      expect(await createPaypalOrderAction({})).toEqual({
        ok: false,
        error: dict.billing.notAllowed,
      });
      expect(await capturePaypalOrderAction({ orderId: "O-1" })).toEqual({
        ok: false,
        error: dict.billing.notAllowed,
      });
      expect(await schedulePlanDowngradeAction({ planId: BASIC.id })).toEqual({
        ok: false,
        error: dict.billing.notAllowed,
      });
      expect(await cancelScheduledPlanChangeAction()).toEqual({
        ok: false,
        error: dict.billing.notAllowed,
      });
      expect(db.queries).toHaveLength(0);
      expect(vi.mocked(createPaypalOrder)).not.toHaveBeenCalled();
    });
  });

  describe("createPaypalOrderAction", () => {
    it("rejects a manually paused organization", async () => {
      db.script("organizations:select", {
        data: makeOrg({ subscription_status: "paused" }),
        error: null,
      });
      const result = await createPaypalOrderAction({});
      expect(result).toEqual({ ok: false, error: dict.billing.accountPaused });
      expect(db.find("billing_payments", "insert")).toHaveLength(0);
    });

    it("does not take payment early for the current plan while active", async () => {
      db.script("organizations:select", { data: makeOrg(), error: null });
      db.script("plans:select", { data: STARTER, error: null });

      const result = await createPaypalOrderAction({});
      expect(result).toEqual({ ok: false, error: dict.billing.notDueYet });
      expect(vi.mocked(createPaypalOrder)).not.toHaveBeenCalled();
      expect(db.find("billing_payments", "insert")).toHaveLength(0);
    });

    it("rejects a downgrade through checkout", async () => {
      db.script("organizations:select", { data: makeOrg(), error: null });
      db.script(
        "plans:select",
        { data: STARTER, error: null },
        { data: BASIC, error: null }
      );

      const result = await createPaypalOrderAction({ planId: BASIC.id });
      expect(result).toEqual({
        ok: false,
        error: dict.billing.downgradeNotAllowed,
      });
      expect(db.find("billing_payments", "insert")).toHaveLength(0);
    });

    it("creates a pending payment + PayPal order for a due renewal", async () => {
      const org = makeOrg({
        subscription_status: "past_due",
        current_period_end: isoFromNow(-2),
        grace_ends_at: isoFromNow(3),
      });
      db.script("organizations:select", { data: org, error: null });
      db.script("plans:select", { data: STARTER, error: null });
      db.script("billing_payments:select", { data: null, error: null });
      db.script("billing_payments:insert", {
        data: { id: PAYMENT_ID },
        error: null,
      });
      db.script("billing_payments:update", { error: null });

      const result = await createPaypalOrderAction({});
      expect(result).toEqual({
        ok: true,
        orderId: "PAYPAL-ORDER-1",
        paymentId: PAYMENT_ID,
        amountUsd: 19.9,
        planName: "Starter",
      });

      expect(db.expectOne("billing_payments", "insert").payload).toEqual({
        organization_id: ORGANIZATION_ID,
        plan_id: STARTER.id,
        status: "pending",
        payment_method: "paypal",
        amount_mad: 199,
        amount_usd: 19.9,
        fx_rate: 10,
        created_by: USER_ID,
      });
      expect(vi.mocked(createPaypalOrder)).toHaveBeenCalledWith({
        amountValue: "19.90",
        customId: PAYMENT_ID,
        description: "Starter — monthly subscription",
        requestId: PAYMENT_ID,
      });
      expect(db.expectOne("billing_payments", "update").payload).toEqual({
        paypal_order_id: "PAYPAL-ORDER-1",
        paypal_status: "CREATED",
      });
      const audit = db.expectOne("billing_audit_log", "insert")
        .payload as Record<string, unknown>;
      expect(audit.action).toBe("payment.checkout_started");
      expect(audit.organization_id).toBe(ORGANIZATION_ID);
    });

    it("creates a card-fields order with the card payment source", async () => {
      const org = makeOrg({
        subscription_status: "past_due",
        current_period_end: isoFromNow(-2),
        grace_ends_at: isoFromNow(3),
      });
      db.script("organizations:select", { data: org, error: null });
      db.script("plans:select", { data: STARTER, error: null });
      db.script("billing_payments:select", { data: null, error: null });
      db.script("billing_payments:insert", {
        data: { id: PAYMENT_ID },
        error: null,
      });
      db.script("billing_payments:update", { error: null });

      const result = await createPaypalOrderAction({ method: "card" });
      expect(result.ok).toBe(true);

      // Pending orders are reused only within the same payment method.
      const lookup = db.expectOne("billing_payments", "select");
      expect(lookup.hasFilter("eq", "payment_method", "card")).toBe(true);

      expect(db.expectOne("billing_payments", "insert").payload).toMatchObject({
        payment_method: "card",
        amount_mad: 199,
        amount_usd: 19.9,
      });
      expect(vi.mocked(createPaypalOrder)).toHaveBeenCalledWith({
        amountValue: "19.90",
        customId: PAYMENT_ID,
        description: "Starter — monthly subscription",
        requestId: PAYMENT_ID,
        paymentSource: "card",
      });
      const audit = db.expectOne("billing_audit_log", "insert")
        .payload as Record<string, unknown>;
      expect(audit.metadata).toMatchObject({ payment_method: "card" });
    });

    it("lets an active tenant upgrade immediately at the new plan's full price", async () => {
      db.script("organizations:select", { data: makeOrg(), error: null });
      db.script(
        "plans:select",
        { data: STARTER, error: null },
        { data: BUSINESS, error: null }
      );
      db.script("billing_payments:select", { data: null, error: null });
      db.script("billing_payments:insert", {
        data: { id: PAYMENT_ID },
        error: null,
      });
      db.script("billing_payments:update", { error: null });

      const result = await createPaypalOrderAction({ planId: BUSINESS.id });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.amountUsd).toBe(39.9);
        expect(result.planName).toBe("Business");
      }
      expect(db.expectOne("billing_payments", "insert").payload).toMatchObject({
        plan_id: BUSINESS.id,
        amount_mad: 399,
        amount_usd: 39.9,
      });
      const audit = db.expectOne("billing_audit_log", "insert")
        .payload as Record<string, unknown>;
      expect(audit.action).toBe("plan.upgrade_checkout_started");
    });

    it("reuses a recent pending order for the same plan and amount", async () => {
      db.script("organizations:select", { data: makeOrg(), error: null });
      db.script(
        "plans:select",
        { data: STARTER, error: null },
        { data: BUSINESS, error: null }
      );
      db.script("billing_payments:select", {
        data: {
          id: "old-payment",
          paypal_order_id: "PAYPAL-OLD",
          amount_usd: 39.9,
          plan_id: BUSINESS.id,
        },
        error: null,
      });

      const result = await createPaypalOrderAction({ planId: BUSINESS.id });
      expect(result).toEqual({
        ok: true,
        orderId: "PAYPAL-OLD",
        paymentId: "old-payment",
        amountUsd: 39.9,
        planName: "Business",
      });
      expect(vi.mocked(createPaypalOrder)).not.toHaveBeenCalled();
      expect(db.find("billing_payments", "insert")).toHaveLength(0);
    });

    it("marks the payment failed when PayPal order creation fails", async () => {
      const org = makeOrg({
        subscription_status: "past_due",
        current_period_end: isoFromNow(-2),
        grace_ends_at: isoFromNow(3),
      });
      db.script("organizations:select", { data: org, error: null });
      db.script("plans:select", { data: STARTER, error: null });
      db.script("billing_payments:select", { data: null, error: null });
      db.script("billing_payments:insert", {
        data: { id: PAYMENT_ID },
        error: null,
      });
      db.script("billing_payments:update", { error: null });
      vi.mocked(createPaypalOrder).mockRejectedValue(new Error("network"));

      const result = await createPaypalOrderAction({});
      expect(result).toEqual({ ok: false, error: dict.billing.paymentFailed });
      expect(db.expectOne("billing_payments", "update").payload).toEqual({
        status: "failed",
        failure_reason: "paypal_create_order_failed",
        paypal_status: "FAILED",
      });
    });
  });

  describe("capturePaypalOrderAction", () => {
    it("verifies a captured order and completes through the RPC", async () => {
      const payment = makePayment();
      db.script("billing_payments:select", { data: payment, error: null });
      db.script("billing_payments:update", { error: null });
      db.scriptRpc("complete_billing_payment", {
        data: {
          ok: true,
          alreadyCompleted: false,
          organizationId: ORGANIZATION_ID,
          paymentId: PAYMENT_ID,
          planId: STARTER.id,
        },
        error: null,
      });

      const result = await capturePaypalOrderAction({
        orderId: "PAYPAL-ORDER-1",
      });
      expect(result).toEqual({ ok: true, alreadyCompleted: false });
      const lookup = db.expectOne("billing_payments", "select");
      expect(lookup.hasFilter("eq", "organization_id", ORGANIZATION_ID)).toBe(
        true
      );
      expect(db.rpcCalls).toEqual([
        {
          name: "complete_billing_payment",
          args: {
            p_payment_id: PAYMENT_ID,
            p_capture_id: "CAPTURE-1",
            p_payer_id: "PAYER-1",
            p_paypal_status: "COMPLETED",
            p_audit_actor: USER_ID,
          },
        },
      ]);
      expect(mockFns.revalidatePath).toHaveBeenCalledWith("/admin/billing");
    });

    it("is idempotent when the payment was already completed", async () => {
      db.script("billing_payments:select", {
        data: makePayment({ status: "completed" }),
        error: null,
      });

      const result = await capturePaypalOrderAction({
        orderId: "PAYPAL-ORDER-1",
      });
      expect(result).toEqual({ ok: true, alreadyCompleted: true });
      expect(vi.mocked(capturePaypalOrder)).not.toHaveBeenCalled();
      expect(db.rpcCalls).toHaveLength(0);
    });

    it("rejects an order that belongs to another organization", async () => {
      db.script("billing_payments:select", { data: null, error: null });
      const result = await capturePaypalOrderAction({
        orderId: "PAYPAL-ORDER-1",
      });
      expect(result).toEqual({ ok: false, error: dict.billing.paymentFailed });
      expect(vi.mocked(capturePaypalOrder)).not.toHaveBeenCalled();
    });

    it("rejects a mismatched amount and marks the payment failed", async () => {
      db.script("billing_payments:select", {
        data: makePayment(),
        error: null,
      });
      db.script("billing_payments:update", { error: null });
      vi.mocked(capturePaypalOrder).mockResolvedValue(completedOrder("1.00"));

      const result = await capturePaypalOrderAction({
        orderId: "PAYPAL-ORDER-1",
      });
      expect(result).toEqual({ ok: false, error: dict.billing.paymentFailed });
      expect(db.rpcCalls).toHaveLength(0);
      expect(db.expectOne("billing_payments", "update").payload).toEqual({
        status: "failed",
        failure_reason: "amount_mismatch",
        paypal_status: "FAILED",
      });
    });

    it("recovers when capture races a webhook that already completed the order", async () => {
      db.script("billing_payments:select", {
        data: makePayment(),
        error: null,
      });
      db.scriptRpc("complete_billing_payment", {
        data: {
          ok: true,
          alreadyCompleted: false,
          organizationId: ORGANIZATION_ID,
        },
        error: null,
      });
      vi.mocked(capturePaypalOrder).mockRejectedValue(new Error("already"));
      vi.mocked(getPaypalOrder).mockResolvedValue(completedOrder());

      const result = await capturePaypalOrderAction({
        orderId: "PAYPAL-ORDER-1",
      });
      expect(result).toEqual({ ok: true, alreadyCompleted: false });
      expect(vi.mocked(getPaypalOrder)).toHaveBeenCalledWith(
        "PAYPAL-ORDER-1"
      );
      expect(db.rpcCalls).toHaveLength(1);
    });
  });

  describe("plan changes", () => {
    it("schedules a downgrade for the end of the current paid period", async () => {
      const effectiveAt = isoFromNow(20);
      db.script("organizations:select", {
        data: makeOrg({ current_period_end: effectiveAt }),
        error: null,
      });
      db.script(
        "plans:select",
        { data: BASIC, error: null },
        { data: STARTER, error: null }
      );
      db.script("organizations:update", { error: null });

      const result = await schedulePlanDowngradeAction({ planId: BASIC.id });
      expect(result).toEqual({ ok: true });
      expect(db.expectOne("organizations", "update").payload).toEqual({
        pending_plan_id: BASIC.id,
        pending_plan_effective_at: effectiveAt,
      });
      const audit = db.expectOne("billing_audit_log", "insert")
        .payload as Record<string, unknown>;
      expect(audit.action).toBe("plan.downgrade_scheduled");
    });

    it("schedules a downgrade for the end of the trial", async () => {
      const trialEnd = isoFromNow(5);
      db.script("organizations:select", {
        data: makeOrg({
          subscription_status: "trialing",
          trial_ends_at: trialEnd,
          current_period_end: null,
          grace_ends_at: isoFromNow(10),
        }),
        error: null,
      });
      db.script(
        "plans:select",
        { data: BASIC, error: null },
        { data: STARTER, error: null }
      );
      db.script("organizations:update", { error: null });

      const result = await schedulePlanDowngradeAction({ planId: BASIC.id });
      expect(result).toEqual({ ok: true });
      expect(db.expectOne("organizations", "update").payload).toEqual({
        pending_plan_id: BASIC.id,
        pending_plan_effective_at: trialEnd,
      });
    });

    it("applies a downgrade immediately when no active paid period remains", async () => {
      db.script("organizations:select", {
        data: makeOrg({
          subscription_status: "unpaid",
          current_period_end: isoFromNow(-10),
          grace_ends_at: isoFromNow(-5),
        }),
        error: null,
      });
      db.script(
        "plans:select",
        { data: BASIC, error: null },
        { data: STARTER, error: null }
      );
      db.script("organizations:update", { error: null });

      const result = await schedulePlanDowngradeAction({ planId: BASIC.id });
      expect(result).toEqual({ ok: true });
      expect(db.expectOne("organizations", "update").payload).toEqual({
        plan_id: BASIC.id,
        pending_plan_id: null,
        pending_plan_effective_at: null,
      });
      const audit = db.expectOne("billing_audit_log", "insert")
        .payload as Record<string, unknown>;
      expect(audit.action).toBe("plan.downgrade_applied");
    });

    it("rejects scheduling the same or a more expensive plan", async () => {
      db.script("organizations:select", { data: makeOrg(), error: null });
      db.script("plans:select", { data: STARTER, error: null });
      expect(
        await schedulePlanDowngradeAction({ planId: STARTER.id })
      ).toEqual({ ok: false, error: dict.billing.downgradeNotAllowed });

      db.script("organizations:select", { data: makeOrg(), error: null });
      db.script(
        "plans:select",
        { data: BUSINESS, error: null },
        { data: STARTER, error: null }
      );
      expect(
        await schedulePlanDowngradeAction({ planId: BUSINESS.id })
      ).toEqual({ ok: false, error: dict.billing.downgradeNotAllowed });
      expect(db.find("organizations", "update")).toHaveLength(0);
    });

    it("rejects a manually paused organization", async () => {
      db.script("organizations:select", {
        data: makeOrg({ subscription_status: "paused" }),
        error: null,
      });
      const result = await schedulePlanDowngradeAction({ planId: BASIC.id });
      expect(result).toEqual({ ok: false, error: dict.billing.accountPaused });
    });

    it("cancels a scheduled downgrade and writes an audit entry", async () => {
      db.script("organizations:select", {
        data: makeOrg({
          pending_plan_id: BASIC.id,
          pending_plan_effective_at: isoFromNow(20),
        }),
        error: null,
      });
      db.script("organizations:update", { error: null });

      const result = await cancelScheduledPlanChangeAction();
      expect(result).toEqual({ ok: true });
      expect(db.expectOne("organizations", "update").payload).toEqual({
        pending_plan_id: null,
        pending_plan_effective_at: null,
      });
      const audit = db.expectOne("billing_audit_log", "insert")
        .payload as Record<string, unknown>;
      expect(audit.action).toBe("plan.downgrade_cancelled");
    });

    it("is a no-op when there is no scheduled downgrade", async () => {
      db.script("organizations:select", { data: makeOrg(), error: null });
      expect(await cancelScheduledPlanChangeAction()).toEqual({ ok: true });
      expect(db.find("organizations", "update")).toHaveLength(0);
    });
  });
});

describe("extendTrialAction", () => {
  let db: FakeDb;

  beforeEach(() => {
    db = resetHarness();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockFns.requireSuperAdmin.mockResolvedValue(adminSession("super_admin"));
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("validates the day range", async () => {
    expect(
      await extendTrialAction({ organizationId: ORGANIZATION_ID, days: 0 })
    ).toEqual({ ok: false, error: dict.billing.adminActionFailed });
    expect(
      await extendTrialAction({ organizationId: ORGANIZATION_ID, days: 91 })
    ).toEqual({ ok: false, error: dict.billing.adminActionFailed });
    expect(db.queries).toHaveLength(0);
  });

  it("refuses to extend a paused organization", async () => {
    db.script("organizations:select", {
      data: {
        id: ORGANIZATION_ID,
        subscription_status: "paused",
        trial_ends_at: null,
        current_period_end: null,
        grace_ends_at: null,
        plan_id: STARTER.id,
        pending_plan_id: null,
        pending_plan_effective_at: null,
      },
      error: null,
    });
    expect(
      await extendTrialAction({ organizationId: ORGANIZATION_ID, days: 7 })
    ).toEqual({ ok: false, error: dict.billing.adminActionFailed });
    expect(db.find("organizations", "update")).toHaveLength(0);
  });

  it("extends from the later of trial end / current period end and can never shorten", async () => {
    db.script("organizations:select", {
      data: {
        id: ORGANIZATION_ID,
        subscription_status: "active",
        trial_ends_at: "2026-06-18T12:00:00.000Z",
        current_period_end: "2026-06-25T12:00:00.000Z",
        grace_ends_at: "2026-06-30T12:00:00.000Z",
        plan_id: STARTER.id,
        pending_plan_id: BASIC.id,
        pending_plan_effective_at: "2026-06-25T12:00:00.000Z",
      },
      error: null,
    });
    db.script("organizations:update", { error: null });

    const result = await extendTrialAction({
      organizationId: ORGANIZATION_ID,
      days: 7,
    });
    expect(result).toEqual({ ok: true });

    // Base is the later current_period_end (Jun 25), +7d = Jul 2; grace +5d = Jul 7.
    const patch = db.expectOne("organizations", "update")
      .payload as Record<string, unknown>;
    expect(patch).toEqual({
      subscription_status: "trialing",
      trial_ends_at: "2026-07-02T12:00:00.000Z",
      grace_ends_at: "2026-07-07T12:00:00.000Z",
      current_period_start: null,
      current_period_end: null,
      // Scheduled downgrade now takes effect at the new trial end.
      pending_plan_effective_at: "2026-07-02T12:00:00.000Z",
    });
    const audit = db.expectOne("billing_audit_log", "insert")
      .payload as Record<string, unknown>;
    expect(audit.action).toBe("trial.extended");
  });

  it("uses now when the previous trial is already over", async () => {
    db.script("organizations:select", {
      data: {
        id: ORGANIZATION_ID,
        subscription_status: "unpaid",
        trial_ends_at: "2026-06-01T12:00:00.000Z",
        current_period_end: null,
        grace_ends_at: "2026-06-06T12:00:00.000Z",
        plan_id: STARTER.id,
        pending_plan_id: null,
        pending_plan_effective_at: null,
      },
      error: null,
    });
    db.script("organizations:update", { error: null });

    const result = await extendTrialAction({
      organizationId: ORGANIZATION_ID,
      days: 14,
    });
    expect(result).toEqual({ ok: true });
    const patch = db.expectOne("organizations", "update")
      .payload as Record<string, unknown>;
    expect(patch.trial_ends_at).toBe("2026-06-29T12:00:00.000Z");
    expect(patch.grace_ends_at).toBe("2026-07-04T12:00:00.000Z");
    expect(patch.pending_plan_effective_at).toBeNull();
  });
});
