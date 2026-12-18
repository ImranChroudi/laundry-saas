"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  capturePaypalOrderAction,
  createPaypalOrderAction,
} from "@/actions/billing";
import type { Dict } from "@/lib/i18n/dictionaries";

type PaypalButtonsConfig = {
  createOrder: () => Promise<string>;
  onApprove: (data: { orderID: string }) => Promise<void>;
  onCancel?: () => void;
  onError?: (error: unknown) => void;
  style?: Record<string, string | number>;
};

type PaypalButtonsInstance = {
  render: (container: HTMLElement) => Promise<void>;
  close?: () => void;
};

type PaypalSdk = {
  Buttons: (config: PaypalButtonsConfig) => PaypalButtonsInstance;
};

type WindowWithPaypal = Window & { paypal?: PaypalSdk };

const SCRIPT_ID = "paypal-checkout-sdk";
let sdkPromise: Promise<PaypalSdk> | null = null;

function loadPaypalSdk(clientId: string): Promise<PaypalSdk> {
  const existing = (window as WindowWithPaypal).paypal;
  if (existing) return Promise.resolve(existing);
  if (sdkPromise) return sdkPromise;

  sdkPromise = new Promise<PaypalSdk>((resolve, reject) => {
    const fail = () => {
      sdkPromise = null;
      reject(new Error("PayPal SDK failed to load"));
    };

    const previous = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    if (previous) {
      previous.addEventListener("load", () => {
        const sdk = (window as WindowWithPaypal).paypal;
        if (sdk) resolve(sdk);
        else fail();
      });
      previous.addEventListener("error", fail);
      return;
    }

    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(
      clientId
    )}&currency=USD&intent=capture&components=buttons`;
    script.async = true;
    script.onload = () => {
      const sdk = (window as WindowWithPaypal).paypal;
      if (sdk) resolve(sdk);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return sdkPromise;
}

/**
 * PayPal Checkout button for one-time monthly payments.
 *
 * The browser only orchestrates the PayPal popup: order creation, capture and
 * verification all happen in server actions. A frontend success callback is
 * never proof of payment — the server checks the capture with PayPal first.
 */
export function PaypalCheckoutButton({
  dict,
  clientId,
  planId,
}: {
  dict: Dict;
  clientId: string | null;
  planId?: string;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    let instance: PaypalButtonsInstance | null = null;
    const container = containerRef.current;

    async function mount() {
      if (!clientId) {
        setState("error");
        return;
      }
      setState("loading");
      try {
        const sdk = await loadPaypalSdk(clientId);
        if (cancelled || !container) return;
        container.innerHTML = "";
        instance = sdk.Buttons({
          style: { layout: "vertical", shape: "pill", label: "paypal", height: 44 },
          createOrder: async () => {
            const result = await createPaypalOrderAction(
              planId ? { planId } : {}
            );
            if (!result.ok) {
              toast.error(result.error);
              throw new Error(result.error);
            }
            return result.orderId;
          },
          onApprove: async (data) => {
            const result = await capturePaypalOrderAction({
              orderId: data.orderID,
            });
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            toast.success(dict.billing.paymentSuccess);
            router.refresh();
          },
          onCancel: () => {
            toast.info(dict.billing.paymentCancelled);
          },
          onError: (error) => {
            console.error("[paypal] checkout error:", error);
            toast.error(dict.billing.paymentFailed);
          },
        });
        await instance.render(container);
        if (!cancelled) setState("ready");
      } catch (error) {
        console.error("[paypal] failed to initialise buttons:", error);
        if (!cancelled) setState("error");
      }
    }

    void mount();

    return () => {
      cancelled = true;
      try {
        instance?.close?.();
      } catch {
        // ignore cleanup errors
      }
      if (container) container.innerHTML = "";
    };
  }, [clientId, planId, dict, router]);

  if (state === "error") {
    return (
      <p className="text-muted-foreground text-xs">
        {dict.billing.paypalUnavailable}
      </p>
    );
  }

  return (
    <div className="grid gap-2">
      <div ref={containerRef} className="min-h-11" dir="ltr" />
      {state === "loading" ? (
        <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
          <Loader2 className="size-3.5 animate-spin" />
          {dict.billing.loadingPaypal}
        </span>
      ) : null}
    </div>
  );
}
