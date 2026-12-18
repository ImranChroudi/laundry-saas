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
  /** Render a specific funding source (e.g. `card`), not only PayPal. */
  fundingSource?: string;
  style?: Record<string, string | number>;
};

type PaypalButtonsInstance = {
  render: (container: HTMLElement) => Promise<void>;
  close?: () => void;
  /** Present on funding-source-specific buttons. */
  isEligible?: () => boolean;
};

type PaypalSdk = {
  Buttons: (config: PaypalButtonsConfig) => PaypalButtonsInstance;
  FUNDING?: {
    PAYPAL?: string;
    CARD?: string;
  };
};

type WindowWithPaypal = Window & { paypal?: PaypalSdk };

const SCRIPT_ID = "paypal-checkout-sdk";
let sdkPromise: Promise<PaypalSdk> | null = null;

function loadPaypalSdk(clientId: string, sandbox: boolean): Promise<PaypalSdk> {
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
    // `enable-funding=card` makes the "Debit or Credit Card" button eligible.
    // `funding-eligibility` lets us check/render that button separately.
    // In sandbox, `buyer-country=US` guarantees the guest card flow is offered
    // regardless of the developer's own IP location.
    const params = new URLSearchParams({
      "client-id": clientId,
      currency: "USD",
      intent: "capture",
      components: "buttons,funding-eligibility",
      "enable-funding": "card",
    });
    if (sandbox) params.set("buyer-country", "US");
    script.src = `https://www.paypal.com/sdk/js?${params.toString()}`;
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
  sandbox = false,
}: {
  dict: Dict;
  clientId: string | null;
  planId?: string;
  /** Show PayPal's sandbox guest-card flow for testing. */
  sandbox?: boolean;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cardContainerRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [cardReady, setCardReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let paypalInstance: PaypalButtonsInstance | null = null;
    let cardInstance: PaypalButtonsInstance | null = null;
    const container = containerRef.current;
    const cardContainer = cardContainerRef.current;

    function buttonsConfig(fundingSource?: string): PaypalButtonsConfig {
      return {
        fundingSource,
        style: {
          layout: "vertical",
          shape: "pill",
          // `label` only applies to the standard PayPal button.
          ...(fundingSource ? {} : { label: "paypal" }),
          height: 44,
        },
        createOrder: async () => {
          const result = await createPaypalOrderAction(planId ? { planId } : {});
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
      };
    }

    async function mount() {
      if (!clientId) {
        setState("error");
        return;
      }
      setState("loading");
      setCardReady(false);

      try {
        const sdk = await loadPaypalSdk(clientId, sandbox);
        if (cancelled) return;

        let rendered = false;

        // Standard PayPal button (PayPal balance/account).
        if (container) {
          container.innerHTML = "";
          try {
            paypalInstance = sdk.Buttons(buttonsConfig());
            await paypalInstance.render(container);
            rendered = true;
          } catch (error) {
            console.error("[paypal] failed to render PayPal button:", error);
            paypalInstance = null;
            container.innerHTML = "";
          }
        }

        // Guest card button: opens PayPal's card form so the buyer can enter
        // debit/credit card details without creating a PayPal account.
        if (cardContainer) {
          cardContainer.innerHTML = "";
          try {
            const candidate = sdk.Buttons(
              buttonsConfig(sdk.FUNDING?.CARD ?? "card")
            );
            if (candidate.isEligible?.() === false) {
              throw new Error("card funding not eligible");
            }
            await candidate.render(cardContainer);
            cardInstance = candidate;
            if (!cancelled) setCardReady(true);
            rendered = true;
          } catch (error) {
            console.warn("[paypal] card button unavailable:", error);
            cardContainer.innerHTML = "";
          }
        }

        if (!cancelled) setState(rendered ? "ready" : "error");
      } catch (error) {
        console.error("[paypal] failed to initialise buttons:", error);
        if (!cancelled) setState("error");
      }
    }

    void mount();

    return () => {
      cancelled = true;
      try {
        paypalInstance?.close?.();
        cardInstance?.close?.();
      } catch {
        // ignore cleanup errors
      }
      if (container) container.innerHTML = "";
      if (cardContainer) cardContainer.innerHTML = "";
    };
  }, [clientId, planId, dict, router, sandbox]);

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
      {cardReady ? (
        <div className="grid gap-2">
          <div className="flex items-center gap-2" aria-hidden>
            <span className="bg-border h-px flex-1" />
            <span className="text-muted-foreground text-[10px] font-medium">
              {dict.billing.orPayWithCard}
            </span>
            <span className="bg-border h-px flex-1" />
          </div>
          <div ref={cardContainerRef} className="min-h-11" dir="ltr" />
        </div>
      ) : (
        // Keep the ref mounted so the card button can be rendered later.
        <div ref={cardContainerRef} className="hidden" dir="ltr" />
      )}
      {state === "loading" ? (
        <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
          <Loader2 className="size-3.5 animate-spin" />
          {dict.billing.loadingPaypal}
        </span>
      ) : null}
    </div>
  );
}
