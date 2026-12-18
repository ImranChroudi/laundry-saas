import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import {
  getPaypalOrder,
  verifyPaypalWebhookSignature,
  type PaypalOrder,
} from "@/lib/billing/paypal";
import { POST } from "@/app/api/webhooks/paypal/route";

import { FakeDb } from "../helpers/fake-supabase";
import { ORGANIZATION_ID, resetHarness } from "../helpers/harness";

vi.mock("next/cache", async () => {
  const { mockFns } = await import("../helpers/harness");
  return { revalidatePath: mockFns.revalidatePath };
});

vi.mock("@/lib/supabase/service", async () => {
  const { mockFns } = await import("../helpers/harness");
  return { createServiceClient: mockFns.createServiceClient };
});

vi.mock("@/lib/billing/paypal", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/paypal")>();
  return {
    ...actual,
    verifyPaypalWebhookSignature: vi.fn(),
    getPaypalOrder: vi.fn(),
  };
});

const PAYMENT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORDER_ID = "PAYPAL-ORDER-1";

function makeRequest(event: Record<string, unknown>): NextRequest {
  return new NextRequest("http://localhost/api/webhooks/paypal", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "paypal-auth-algo": "SHA256withRSA",
      "paypal-cert-url": "https://api.paypal.com/cert",
      "paypal-transmission-id": "tx-1",
      "paypal-transmission-sig": "sig",
      "paypal-transmission-time": "2026-06-15T00:00:00Z",
    },
    body: JSON.stringify(event),
  });
}

function captureCompletedEvent(id = "WH-1") {
  return {
    id,
    event_type: "PAYMENT.CAPTURE.COMPLETED",
    resource: {
      id: "CAPTURE-1",
      status: "COMPLETED",
      supplementary_data: { related_ids: { order_id: ORDER_ID } },
    },
  };
}

function payment(overrides: Record<string, unknown> = {}) {
  return {
    id: PAYMENT_ID,
    organization_id: ORGANIZATION_ID,
    plan_id: "starter",
    status: "pending",
    amount_usd: 19.9,
    amount_mad: 199,
    fx_rate: 10,
    ...overrides,
  };
}

function completedOrder(): PaypalOrder {
  return {
    id: ORDER_ID,
    status: "COMPLETED",
    purchase_units: [
      {
        custom_id: PAYMENT_ID,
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
  };
}

describe("POST /api/webhooks/paypal", () => {
  let db: FakeDb;

  beforeEach(() => {
    db = resetHarness();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(verifyPaypalWebhookSignature).mockResolvedValue(true);
    vi.mocked(getPaypalOrder).mockResolvedValue(completedOrder());
  });

  it("rejects an invalid signature without touching the database", async () => {
    vi.mocked(verifyPaypalWebhookSignature).mockResolvedValue(false);
    const response = await POST(makeRequest(captureCompletedEvent()));
    expect(response.status).toBe(401);
    expect(db.queries).toHaveLength(0);
  });

  it("rejects a malformed payload", async () => {
    const response = await POST(
      new NextRequest("http://localhost/api/webhooks/paypal", {
        method: "POST",
        body: "not json",
      })
    );
    expect(response.status).toBe(400);
    expect(verifyPaypalWebhookSignature).not.toHaveBeenCalled();
  });

  it("acknowledges an already processed event without re-running it", async () => {
    db.script("paypal_webhook_events:select", {
      data: { event_id: "WH-1", status: "processed" },
      error: null,
    });

    const response = await POST(makeRequest(captureCompletedEvent()));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      received: true,
      duplicate: true,
    });
    expect(vi.mocked(getPaypalOrder)).not.toHaveBeenCalled();
    expect(db.rpcCalls).toHaveLength(0);
    expect(db.find("billing_payments", "select")).toHaveLength(0);
  });

  it("re-fetches and verifies the order, then completes through the RPC", async () => {
    db.script("paypal_webhook_events:select", { data: null, error: null });
    db.script("billing_payments:select", { data: payment(), error: null });
    db.script("billing_payments:update", { error: null });
    db.scriptRpc("complete_billing_payment", {
      data: {
        ok: true,
        alreadyCompleted: false,
        organizationId: ORGANIZATION_ID,
        paymentId: PAYMENT_ID,
      },
      error: null,
    });

    const response = await POST(makeRequest(captureCompletedEvent()));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ received: true });

    expect(vi.mocked(getPaypalOrder)).toHaveBeenCalledWith(ORDER_ID);
    expect(db.rpcCalls).toEqual([
      {
        name: "complete_billing_payment",
        args: {
          p_payment_id: PAYMENT_ID,
          p_capture_id: "CAPTURE-1",
          p_payer_id: "PAYER-1",
          p_paypal_status: "COMPLETED",
          p_audit_actor: null,
        },
      },
    ]);
    const eventUpdate = db.find("paypal_webhook_events", "update").at(-1);
    expect(eventUpdate?.payload).toMatchObject({ status: "processed" });
    expect(eventUpdate?.hasFilter("eq", "event_id", "WH-1")).toBe(true);
  });

  it("does not complete twice when the payment is already completed", async () => {
    db.script("paypal_webhook_events:select", { data: null, error: null });
    db.script("billing_payments:select", {
      data: payment({ status: "completed" }),
      error: null,
    });

    const response = await POST(makeRequest(captureCompletedEvent()));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      received: true,
      duplicate: true,
    });
    expect(db.rpcCalls).toHaveLength(0);
    expect(vi.mocked(getPaypalOrder)).not.toHaveBeenCalled();
  });

  it("marks the event failed but does not grant access when verification fails", async () => {
    db.script("paypal_webhook_events:select", { data: null, error: null });
    db.script("billing_payments:select", { data: payment(), error: null });
    vi.mocked(getPaypalOrder).mockResolvedValue({
      ...completedOrder(),
      status: "APPROVED",
    });

    const response = await POST(makeRequest(captureCompletedEvent()));
    expect(response.status).toBe(200);
    expect(db.rpcCalls).toHaveLength(0);
    const eventUpdate = db.find("paypal_webhook_events", "update").at(-1);
    expect(eventUpdate?.payload).toMatchObject({
      status: "failed",
      error: "verification_order_not_completed",
    });
  });

  it("marks a pending payment failed on PAYMENT.CAPTURE.DENIED", async () => {
    db.script("paypal_webhook_events:select", { data: null, error: null });
    db.script("billing_payments:select", { data: payment(), error: null });
    db.script("billing_payments:update", { error: null });

    const response = await POST(
      makeRequest({
        id: "WH-2",
        event_type: "PAYMENT.CAPTURE.DENIED",
        resource: {
          id: "CAPTURE-2",
          status: "DENIED",
          supplementary_data: { related_ids: { order_id: ORDER_ID } },
        },
      })
    );
    expect(response.status).toBe(200);
    expect(db.expectOne("billing_payments", "update").payload).toEqual({
      status: "failed",
      failure_reason: "paypal_capture_denied",
      paypal_status: "FAILED",
    });
    expect(db.rpcCalls).toHaveLength(0);
    const eventUpdate = db.find("paypal_webhook_events", "update").at(-1);
    expect(eventUpdate?.payload).toMatchObject({ status: "processed" });
  });

  it("ignores unrelated events", async () => {
    db.script("paypal_webhook_events:select", { data: null, error: null });
    const response = await POST(
      makeRequest({ id: "WH-3", event_type: "BILLING.SUBSCRIPTION.CREATED" })
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      received: true,
      ignored: true,
    });
    expect(db.find("billing_payments", "select")).toHaveLength(0);
    const eventUpdate = db.find("paypal_webhook_events", "update").at(-1);
    expect(eventUpdate?.payload).toMatchObject({ status: "ignored" });
  });

  it("retries a previously failed event without inserting a duplicate row", async () => {
    db.script("paypal_webhook_events:select", {
      data: { event_id: "WH-1", status: "failed" },
      error: null,
    });
    db.script("billing_payments:select", { data: payment(), error: null });
    db.scriptRpc("complete_billing_payment", {
      data: {
        ok: true,
        alreadyCompleted: false,
        organizationId: ORGANIZATION_ID,
      },
      error: null,
    });

    const response = await POST(makeRequest(captureCompletedEvent()));
    expect(response.status).toBe(200);
    expect(db.find("paypal_webhook_events", "insert")).toHaveLength(0);
    expect(db.rpcCalls).toHaveLength(1);
  });

  it("returns 500 when PayPal cannot be reached so PayPal retries", async () => {
    db.script("paypal_webhook_events:select", { data: null, error: null });
    db.script("billing_payments:select", { data: payment(), error: null });
    vi.mocked(getPaypalOrder).mockRejectedValue(new Error("timeout"));

    const response = await POST(makeRequest(captureCompletedEvent()));
    expect(response.status).toBe(500);
    expect(db.rpcCalls).toHaveLength(0);
    const eventUpdate = db.find("paypal_webhook_events", "update").at(-1);
    expect(eventUpdate?.payload).toMatchObject({
      status: "failed",
      error: "processing_error",
    });
  });
});
