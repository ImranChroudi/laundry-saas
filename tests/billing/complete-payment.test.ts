import { beforeEach, describe, expect, it, vi } from "vitest";

import { FakeDb } from "../helpers/fake-supabase";

const { dbHolder } = vi.hoisted(() => ({ dbHolder: { db: null as FakeDb | null } }));

vi.mock("@/lib/supabase/service", async () => {
  return {
    createServiceClient: () => {
      if (!dbHolder.db) throw new Error("FakeDb not initialised");
      return dbHolder.db;
    },
  };
});

import {
  completeBillingPayment,
  recordPaymentFailure,
  verifyPaypalOrderForPayment,
} from "@/lib/billing/service";
import type { PaypalOrder } from "@/lib/billing/paypal";

const PAYMENT = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  amount_usd: 19.9,
};

function order(overrides: Partial<PaypalOrder> = {}): PaypalOrder {
  return {
    id: "ORDER-1",
    status: "COMPLETED",
    purchase_units: [
      {
        custom_id: PAYMENT.id,
        amount: { currency_code: "USD", value: "19.90" },
        payments: {
          captures: [
            {
              id: "CAPTURE-1",
              status: "COMPLETED",
              amount: { currency_code: "USD", value: "19.90" },
            },
          ],
        },
      },
    ],
    payer: { payer_id: "PAYER-1" },
    ...overrides,
  };
}

describe("verifyPaypalOrderForPayment", () => {
  it("accepts a completed order with matching custom_id, currency and amount", () => {
    const result = verifyPaypalOrderForPayment(order(), PAYMENT);
    expect(result).toEqual({
      ok: true,
      captureId: "CAPTURE-1",
      payerId: "PAYER-1",
      paypalStatus: "COMPLETED",
    });
  });

  it("rejects non-completed orders", () => {
    const result = verifyPaypalOrderForPayment(
      order({ status: "APPROVED" }),
      PAYMENT
    );
    expect(result).toEqual({ ok: false, reason: "order_not_completed" });
  });

  it("rejects a payment belonging to another payment attempt", () => {
    const result = verifyPaypalOrderForPayment(
      order({
        purchase_units: [
          {
            custom_id: "other-payment",
            amount: { currency_code: "USD", value: "19.90" },
            payments: {
              captures: [
                {
                  id: "CAPTURE-1",
                  status: "COMPLETED",
                  amount: { currency_code: "USD", value: "19.90" },
                },
              ],
            },
          },
        ],
      }),
      PAYMENT
    );
    expect(result).toEqual({ ok: false, reason: "custom_id_mismatch" });
  });

  it("rejects an underpaid amount", () => {
    const result = verifyPaypalOrderForPayment(
      order({
        purchase_units: [
          {
            custom_id: PAYMENT.id,
            amount: { currency_code: "USD", value: "1.00" },
            payments: {
              captures: [
                {
                  id: "CAPTURE-1",
                  status: "COMPLETED",
                  amount: { currency_code: "USD", value: "1.00" },
                },
              ],
            },
          },
        ],
      }),
      PAYMENT
    );
    expect(result).toEqual({ ok: false, reason: "amount_mismatch" });
  });

  it("rejects another currency", () => {
    const result = verifyPaypalOrderForPayment(
      order({
        purchase_units: [
          {
            custom_id: PAYMENT.id,
            amount: { currency_code: "MAD", value: "19.90" },
            payments: {
              captures: [
                {
                  id: "CAPTURE-1",
                  status: "COMPLETED",
                  amount: { currency_code: "MAD", value: "19.90" },
                },
              ],
            },
          },
        ],
      }),
      PAYMENT
    );
    expect(result).toEqual({ ok: false, reason: "currency_mismatch" });
  });

  it("rejects an order with no completed capture", () => {
    const result = verifyPaypalOrderForPayment(
      order({
        purchase_units: [
          {
            custom_id: PAYMENT.id,
            amount: { currency_code: "USD", value: "19.90" },
            payments: {
              captures: [
                {
                  id: "CAPTURE-1",
                  status: "PENDING",
                  amount: { currency_code: "USD", value: "19.90" },
                },
              ],
            },
          },
        ],
      }),
      PAYMENT
    );
    expect(result).toEqual({ ok: false, reason: "capture_not_completed" });
  });
});

describe("completeBillingPayment", () => {
  beforeEach(() => {
    dbHolder.db = new FakeDb();
  });

  it("calls the row-locked RPC with the verified capture data", async () => {
    dbHolder.db!.scriptRpc("complete_billing_payment", {
      data: {
        ok: true,
        alreadyCompleted: false,
        organizationId: "org-1",
        paymentId: PAYMENT.id,
        planId: "starter",
        periodStart: "2026-06-15T12:00:00.000Z",
        periodEnd: "2026-07-15T12:00:00.000Z",
      },
      error: null,
    });

    const result = await completeBillingPayment({
      paymentId: PAYMENT.id,
      captureId: "CAPTURE-1",
      payerId: "PAYER-1",
      paypalStatus: "COMPLETED",
      auditActor: "admin-1",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.alreadyCompleted).toBe(false);
      expect(result.organizationId).toBe("org-1");
      expect(result.planId).toBe("starter");
    }
    expect(dbHolder.db!.rpcCalls).toEqual([
      {
        name: "complete_billing_payment",
        args: {
          p_payment_id: PAYMENT.id,
          p_capture_id: "CAPTURE-1",
          p_payer_id: "PAYER-1",
          p_paypal_status: "COMPLETED",
          p_audit_actor: "admin-1",
        },
      },
    ]);
  });

  it("is idempotent on an already completed payment", async () => {
    dbHolder.db!.scriptRpc("complete_billing_payment", {
      data: {
        ok: true,
        alreadyCompleted: true,
        organizationId: "org-1",
        paymentId: PAYMENT.id,
      },
      error: null,
    });

    const result = await completeBillingPayment({
      paymentId: PAYMENT.id,
      captureId: "CAPTURE-1",
    });
    expect(result).toMatchObject({
      ok: true,
      alreadyCompleted: true,
      organizationId: "org-1",
    });
  });

  it("propagates a non-pending rejection", async () => {
    dbHolder.db!.scriptRpc("complete_billing_payment", {
      data: { ok: false, reason: "payment_not_pending" },
      error: null,
    });
    const result = await completeBillingPayment({
      paymentId: PAYMENT.id,
      captureId: "CAPTURE-1",
    });
    expect(result).toEqual({ ok: false, reason: "payment_not_pending" });
  });

  it("returns rpc_failed on a database error", async () => {
    dbHolder.db!.scriptRpc("complete_billing_payment", {
      data: null,
      error: { message: "boom" },
    });
    const result = await completeBillingPayment({
      paymentId: PAYMENT.id,
      captureId: "CAPTURE-1",
    });
    expect(result).toEqual({ ok: false, reason: "rpc_failed" });
  });

  it("marks only a pending payment as failed", async () => {
    await recordPaymentFailure(PAYMENT.id, "amount_mismatch");
    const update = dbHolder.db!.expectOne("billing_payments", "update");
    expect(update.payload).toEqual({
      status: "failed",
      failure_reason: "amount_mismatch",
      paypal_status: "FAILED",
    });
    expect(update.hasFilter("eq", "id", PAYMENT.id)).toBe(true);
    expect(update.hasFilter("eq", "status", "pending")).toBe(true);
  });
});
