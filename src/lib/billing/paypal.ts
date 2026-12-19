import "server-only";

/**
 * Minimal server-side PayPal REST client (Orders v2 + webhook verification).
 *
 * No SDK is added: the three calls we need are plain REST calls with an
 * OAuth2 client-credentials token. All secrets stay server-side; the browser
 * only ever receives a PayPal order id (and the public client id).
 */

export class PaypalApiError extends Error {
  status: number;
  body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "PaypalApiError";
    this.status = status;
    this.body = body;
  }
}

export type PaypalAmount = {
  currency_code?: string;
  value?: string;
};

export type PaypalCapture = {
  id?: string;
  status?: string;
  amount?: PaypalAmount;
  custom_id?: string;
  invoice_id?: string;
  supplementary_data?: {
    related_ids?: { order_id?: string };
  };
};

export type PaypalOrder = {
  id: string;
  status?: string;
  intent?: string;
  purchase_units?: Array<{
    reference_id?: string;
    custom_id?: string;
    description?: string;
    amount?: PaypalAmount;
    payments?: {
      captures?: PaypalCapture[];
    };
  }>;
  payer?: {
    payer_id?: string;
    email_address?: string;
    name?: { given_name?: string; surname?: string };
  };
};

type PaypalTokenResponse = {
  access_token?: string;
  expires_in?: number;
};

function paypalBaseUrl(): "https://api-m.sandbox.paypal.com" | "https://api-m.paypal.com" {
  return process.env.PAYPAL_ENV === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
}

function requirePaypalConfig(): { clientId: string; clientSecret: string } {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("PayPal is not configured (missing client credentials)");
  }
  return { clientId, clientSecret };
}

let tokenCache: { token: string; expiresAt: number } | null = null;

/** For tests only: clear the in-memory OAuth token. */
export function resetPaypalTokenCache(): void {
  tokenCache = null;
}

export async function getPaypalAccessToken(
  fetchImpl: typeof fetch = fetch
): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now()) {
    return tokenCache.token;
  }

  const { clientId, clientSecret } = requirePaypalConfig();
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

  const response = await fetchImpl(`${paypalBaseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(15_000),
  });

  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!response.ok) {
    throw new PaypalApiError(
      "PayPal authentication failed",
      response.status,
      body
    );
  }

  const token = (body as PaypalTokenResponse | null)?.access_token;
  if (!token) {
    throw new PaypalApiError(
      "PayPal authentication returned no access token",
      response.status,
      body
    );
  }

  const expiresIn = Number((body as PaypalTokenResponse).expires_in ?? 0);
  const ttlMs = Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn * 1000 : 300_000;
  tokenCache = {
    token,
    // Renew a minute early so an in-flight request never uses a dead token.
    expiresAt: Date.now() + Math.max(0, ttlMs - 60_000),
  };
  return token;
}

async function paypalRequest<T>(
  path: string,
  init: {
    method: string;
    body?: unknown;
    headers?: Record<string, string>;
  },
  fetchImpl: typeof fetch = fetch
): Promise<T> {
  const token = await getPaypalAccessToken(fetchImpl);
  const response = await fetchImpl(`${paypalBaseUrl()}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.headers ?? {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(20_000),
  });

  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!response.ok) {
    const message =
      (body as { message?: string } | null)?.message ??
      `PayPal request failed (${response.status})`;
    throw new PaypalApiError(message, response.status, body);
  }

  return body as T;
}

export async function createPaypalOrder(
  args: {
    amountValue: string;
    customId: string;
    description: string;
    requestId?: string;
    /**
     * `card` creates an order prepared for PayPal's embedded card fields
     * (Advanced Credit & Debit Card payments) with a 3D Secure contingency.
     * `paypal` (default) creates a normal wallet order.
     */
    paymentSource?: "paypal" | "card";
    returnUrl?: string;
    cancelUrl?: string;
  },
  fetchImpl: typeof fetch = fetch
): Promise<PaypalOrder> {
  const body: Record<string, unknown> = {
    intent: "CAPTURE",
    purchase_units: [
      {
        reference_id: "default",
        custom_id: args.customId,
        description: args.description.slice(0, 127),
        amount: {
          currency_code: "USD",
          value: args.amountValue,
        },
      },
    ],
  };

  if (args.paymentSource === "card") {
    body.payment_source = {
      card: {
        attributes: {
          // The SDK opens the 3DS challenge when the issuer/region requires it
          // (PSD2). Non-PSD2 cards skip it automatically.
          verification: { method: "SCA_WHEN_REQUIRED" },
        },
        experience_context: {
          shipping_preference: "NO_SHIPPING",
          user_action: "PAY_NOW",
          ...(args.returnUrl ? { return_url: args.returnUrl } : {}),
          ...(args.cancelUrl ? { cancel_url: args.cancelUrl } : {}),
        },
      },
    };
  }

  return paypalRequest<PaypalOrder>(
    "/v2/checkout/orders",
    {
      method: "POST",
      headers: args.requestId ? { "PayPal-Request-Id": args.requestId } : undefined,
      body,
    },
    fetchImpl
  );
}

export async function capturePaypalOrder(
  orderId: string,
  args: { requestId?: string } = {},
  fetchImpl: typeof fetch = fetch
): Promise<PaypalOrder> {
  if (!orderId) throw new Error("Missing PayPal order id");
  return paypalRequest<PaypalOrder>(
    `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
    {
      method: "POST",
      headers: args.requestId ? { "PayPal-Request-Id": args.requestId } : undefined,
      body: {},
    },
    fetchImpl
  );
}

export async function getPaypalOrder(
  orderId: string,
  fetchImpl: typeof fetch = fetch
): Promise<PaypalOrder> {
  if (!orderId) throw new Error("Missing PayPal order id");
  return paypalRequest<PaypalOrder>(
    `/v2/checkout/orders/${encodeURIComponent(orderId)}`,
    { method: "GET" },
    fetchImpl
  );
}

export type PaypalWebhookHeaders = {
  authAlgo: string | null;
  certUrl: string | null;
  transmissionId: string | null;
  transmissionSig: string | null;
  transmissionTime: string | null;
};

export function readPaypalWebhookHeaders(headers: Headers): PaypalWebhookHeaders {
  return {
    authAlgo: headers.get("paypal-auth-algo"),
    certUrl: headers.get("paypal-cert-url"),
    transmissionId: headers.get("paypal-transmission-id"),
    transmissionSig: headers.get("paypal-transmission-sig"),
    transmissionTime: headers.get("paypal-transmission-time"),
  };
}

/**
 * Verify a webhook using PayPal's verify-webhook-signature endpoint. The
 * webhook id is required; a missing id must fail closed (never trust the
 * payload without verification).
 */
export async function verifyPaypalWebhookSignature(
  headers: PaypalWebhookHeaders,
  event: unknown,
  fetchImpl: typeof fetch = fetch
): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) {
    console.error("[paypal] PAYPAL_WEBHOOK_ID is not configured; rejecting webhook");
    return false;
  }
  if (
    !headers.authAlgo ||
    !headers.certUrl ||
    !headers.transmissionId ||
    !headers.transmissionSig ||
    !headers.transmissionTime
  ) {
    return false;
  }

  // PayPal requires the exact JSON event body. We re-serialize the parsed
  // object because our route parses it once; the verification API accepts the
  // object as `webhook_event`.
  const result = await paypalRequest<{ verification_status?: string }>(
    "/v1/notifications/verify-webhook-signature",
    {
      method: "POST",
      body: {
        auth_algo: headers.authAlgo,
        cert_url: headers.certUrl,
        transmission_id: headers.transmissionId,
        transmission_sig: headers.transmissionSig,
        transmission_time: headers.transmissionTime,
        webhook_id: webhookId,
        webhook_event: event,
      },
    },
    fetchImpl
  );

  return result.verification_status === "SUCCESS";
}
