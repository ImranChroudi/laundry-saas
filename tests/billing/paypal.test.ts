import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  capturePaypalOrder,
  createPaypalOrder,
  resetPaypalTokenCache,
  verifyPaypalWebhookSignature,
} from "@/lib/billing/paypal";

const ENV_KEYS = [
  "PAYPAL_ENV",
  "PAYPAL_CLIENT_ID",
  "PAYPAL_CLIENT_SECRET",
  "PAYPAL_WEBHOOK_ID",
] as const;

let savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string>>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function tokenResponse() {
  return jsonResponse({ access_token: "tok-123", expires_in: 3600 });
}

describe("PayPal client", () => {
  beforeEach(() => {
    savedEnv = {};
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
    }
    process.env.PAYPAL_ENV = "sandbox";
    process.env.PAYPAL_CLIENT_ID = "client-id";
    process.env.PAYPAL_CLIENT_SECRET = "client-secret";
    process.env.PAYPAL_WEBHOOK_ID = "webhook-id";
    resetPaypalTokenCache();
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    resetPaypalTokenCache();
  });

  it("creates a USD CAPTURE order with custom_id and idempotency header", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(
        jsonResponse({ id: "PAYPAL-ORDER-1", status: "CREATED" }, 201)
      );

    const order = await createPaypalOrder(
      {
        amountValue: "19.90",
        customId: "payment-1",
        description: "Starter — monthly subscription",
        requestId: "payment-1",
      },
      fetchMock
    );

    expect(order.id).toBe("PAYPAL-ORDER-1");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe("https://api-m.sandbox.paypal.com/v2/checkout/orders");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer tok-123"
    );
    expect(
      (init?.headers as Record<string, string>)["PayPal-Request-Id"]
    ).toBe("payment-1");
    expect(JSON.parse(String(init?.body))).toEqual({
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: "default",
          custom_id: "payment-1",
          description: "Starter — monthly subscription",
          amount: { currency_code: "USD", value: "19.90" },
        },
      ],
    });
  });

  it("creates a card-fields order with a 3DS contingency and return URLs", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(
        jsonResponse({ id: "PAYPAL-CARD-1", status: "CREATED" }, 201)
      );

    await createPaypalOrder(
      {
        amountValue: "19.90",
        customId: "payment-1",
        description: "Starter — monthly subscription",
        requestId: "payment-1",
        paymentSource: "card",
        returnUrl: "https://example.com/admin/billing",
        cancelUrl: "https://example.com/admin/billing",
      },
      fetchMock
    );

    const [, init] = fetchMock.mock.calls[1]!;
    expect(JSON.parse(String(init?.body))).toMatchObject({
      intent: "CAPTURE",
      payment_source: {
        card: {
          attributes: {
            verification: { method: "SCA_WHEN_REQUIRED" },
          },
          experience_context: {
            shipping_preference: "NO_SHIPPING",
            user_action: "PAY_NOW",
            return_url: "https://example.com/admin/billing",
            cancel_url: "https://example.com/admin/billing",
          },
        },
      },
    });
  });

  it("captures an order by id", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(
        jsonResponse({ id: "PAYPAL-ORDER-1", status: "COMPLETED" })
      );

    const order = await capturePaypalOrder(
      "PAYPAL-ORDER-1",
      { requestId: "req-1" },
      fetchMock
    );

    expect(order.status).toBe("COMPLETED");
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe(
      "https://api-m.sandbox.paypal.com/v2/checkout/orders/PAYPAL-ORDER-1/capture"
    );
    expect(init?.method).toBe("POST");
    expect(
      (init?.headers as Record<string, string>)["PayPal-Request-Id"]
    ).toBe("req-1");
  });

  it("throws when PayPal rejects the request", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(
        jsonResponse({ message: "UNPROCESSABLE_ENTITY" }, 422)
      );

    await expect(
      createPaypalOrder(
        { amountValue: "1.00", customId: "x", description: "x" },
        fetchMock
      )
    ).rejects.toMatchObject({ status: 422 });
  });

  describe("verifyPaypalWebhookSignature", () => {
    const headers = {
      authAlgo: "SHA256withRSA",
      certUrl: "https://api.paypal.com/v1/notifications/certs/CERT-1",
      transmissionId: "tx-1",
      transmissionSig: "sig",
      transmissionTime: "2026-06-15T00:00:00Z",
    };

    it("fails closed without PAYPAL_WEBHOOK_ID", async () => {
      delete process.env.PAYPAL_WEBHOOK_ID;
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const fetchMock = vi.fn<typeof fetch>();

      const result = await verifyPaypalWebhookSignature(
        headers,
        { id: "WH-1" },
        fetchMock
      );

      expect(result).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
      consoleError.mockRestore();
    });

    it("fails closed when signature headers are missing", async () => {
      const fetchMock = vi.fn<typeof fetch>();
      const result = await verifyPaypalWebhookSignature(
        { ...headers, transmissionSig: null },
        { id: "WH-1" },
        fetchMock
      );
      expect(result).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("accepts only PayPal's SUCCESS verification status", async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(tokenResponse())
        .mockResolvedValueOnce(jsonResponse({ verification_status: "SUCCESS" }));

      const ok = await verifyPaypalWebhookSignature(
        headers,
        { id: "WH-1" },
        fetchMock
      );
      expect(ok).toBe(true);

      const [url, init] = fetchMock.mock.calls[1]!;
      expect(url).toBe(
        "https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature"
      );
      const body = JSON.parse(String(init?.body));
      expect(body.webhook_id).toBe("webhook-id");
      expect(body.transmission_sig).toBe("sig");
      expect(body.webhook_event).toEqual({ id: "WH-1" });
    });

    it("rejects when PayPal returns FAILURE", async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(tokenResponse())
        .mockResolvedValueOnce(jsonResponse({ verification_status: "FAILURE" }));

      const ok = await verifyPaypalWebhookSignature(
        headers,
        { id: "WH-1" },
        fetchMock
      );
      expect(ok).toBe(false);
    });
  });
});
