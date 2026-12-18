import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

import {
  getPaypalOrder,
  readPaypalWebhookHeaders,
  verifyPaypalWebhookSignature,
} from "@/lib/billing/paypal";
import {
  completeBillingPayment,
  recordPaymentFailure,
  verifyPaypalOrderForPayment,
} from "@/lib/billing/service";
import { createServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

type WebhookEvent = {
  id?: string;
  event_type?: string;
  resource_type?: string;
  resource?: {
    id?: string;
    status?: string;
    custom_id?: string;
    supplementary_data?: {
      related_ids?: { order_id?: string };
    };
  };
};

function orderIdFromEvent(event: WebhookEvent): string | null {
  const resource = event.resource;
  if (!resource) return null;
  if (resource.supplementary_data?.related_ids?.order_id) {
    return resource.supplementary_data.related_ids.order_id;
  }
  if (event.event_type === "CHECKOUT.ORDER.COMPLETED") {
    return resource.id ?? null;
  }
  return null;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  let event: WebhookEvent;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") throw new Error("not an object");
    event = parsed as WebhookEvent;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!event.id || !event.event_type) {
    return NextResponse.json({ error: "Missing event id" }, { status: 400 });
  }

  // 1) Signature verification with PayPal. Never trust an unsigned payload.
  let verified = false;
  try {
    verified = await verifyPaypalWebhookSignature(
      readPaypalWebhookHeaders(request.headers),
      event
    );
  } catch (error) {
    console.error("[paypal-webhook] signature verification error:", error);
    return NextResponse.json({ error: "Verification failed" }, { status: 502 });
  }
  if (!verified) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const service = createServiceClient();
  const eventId = event.id;
  const eventType = event.event_type;

  // 2) Deduplicate by PayPal event id. A previously failed event may be
  // retried; processed/ignored events are acknowledged and skipped.
  const { data: existing, error: existingError } = await service
    .from("paypal_webhook_events")
    .select("event_id, status")
    .eq("event_id", eventId)
    .maybeSingle();

  if (existingError) {
    console.error("[paypal-webhook] event lookup failed:", existingError);
    return NextResponse.json({ error: "Storage error" }, { status: 500 });
  }

  if (existing) {
    if (existing.status === "processed" || existing.status === "ignored") {
      return NextResponse.json({ received: true, duplicate: true });
    }
  } else {
    const { error: insertError } = await service
      .from("paypal_webhook_events")
      .insert({
        event_id: eventId,
        event_type: eventType,
        resource_id: event.resource?.id ?? null,
        payload: event as never,
        status: "received",
      });

    if (insertError) {
      // A concurrent delivery may have inserted the same event first.
      if (insertError.code === "23505") {
        const { data: raced } = await service
          .from("paypal_webhook_events")
          .select("event_id, status")
          .eq("event_id", eventId)
          .maybeSingle();
        if (raced?.status === "processed" || raced?.status === "ignored") {
          return NextResponse.json({ received: true, duplicate: true });
        }
      } else {
        console.error("[paypal-webhook] event insert failed:", insertError);
        return NextResponse.json({ error: "Storage error" }, { status: 500 });
      }
    }
  }

  const markEvent = async (
    status: "processed" | "failed" | "ignored",
    error?: string
  ) => {
    await service
      .from("paypal_webhook_events")
      .update({
        status,
        error: error?.slice(0, 500) ?? null,
        processed_at: new Date().toISOString(),
      })
      .eq("event_id", eventId);
  };

  // 3) Only the completion/denial events matter for one-time Checkout.
  const relevant =
    eventType === "PAYMENT.CAPTURE.COMPLETED" ||
    eventType === "CHECKOUT.ORDER.COMPLETED" ||
    eventType === "PAYMENT.CAPTURE.DENIED";
  if (!relevant) {
    await markEvent("ignored");
    return NextResponse.json({ received: true, ignored: true });
  }

  const orderId = orderIdFromEvent(event);
  if (!orderId) {
    await markEvent("failed", "missing_order_id");
    return NextResponse.json({ received: true });
  }

  try {
    const { data: payment, error: paymentError } = await service
      .from("billing_payments")
      .select("id, organization_id, plan_id, status, amount_usd, amount_mad, fx_rate")
      .eq("paypal_order_id", orderId)
      .maybeSingle();

    if (paymentError) throw paymentError;
    if (!payment) {
      await markEvent("failed", "payment_not_found");
      return NextResponse.json({ received: true });
    }

    if (payment.status === "completed") {
      await markEvent("processed");
      return NextResponse.json({ received: true, duplicate: true });
    }

    if (eventType === "PAYMENT.CAPTURE.DENIED") {
      if (payment.status === "pending") {
        await recordPaymentFailure(payment.id, "paypal_capture_denied");
      }
      await markEvent("processed");
      return NextResponse.json({ received: true });
    }

    if (payment.status !== "pending") {
      await markEvent("failed", `payment_status_${payment.status}`);
      return NextResponse.json({ received: true });
    }

    // Re-fetch the order from PayPal and verify it before granting access.
    const order = await getPaypalOrder(orderId);
    const verification = verifyPaypalOrderForPayment(order, payment);
    if (!verification.ok) {
      await markEvent("failed", `verification_${verification.reason}`);
      return NextResponse.json({ received: true });
    }

    const completion = await completeBillingPayment({
      paymentId: payment.id,
      captureId: verification.captureId,
      payerId: verification.payerId,
      paypalStatus: verification.paypalStatus,
      auditActor: null,
    });

    if (!completion.ok) {
      await markEvent("failed", `completion_${completion.reason}`);
      return NextResponse.json({ received: true });
    }

    await markEvent("processed");
    revalidatePath("/admin");
    revalidatePath("/admin/billing");
    revalidatePath("/super-admin/billing");
    revalidatePath("/super-admin/organizations");
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[paypal-webhook] processing failed:", error);
    await markEvent("failed", "processing_error");
    // 500 lets PayPal retry; the event row stays `failed` so a retry resumes.
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
}
