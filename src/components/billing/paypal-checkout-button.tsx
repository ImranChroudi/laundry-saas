"use client";

import { CreditCard, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  capturePaypalOrderAction,
  createPaypalOrderAction,
} from "@/actions/billing";
import { Button } from "@/components/ui/button";
import type { Dict } from "@/lib/i18n/dictionaries";

import { PaypalCardDialog } from "./paypal-card-dialog";
import {
  loadPaypalSdk,
  type PaypalButtonsInstance,
} from "./paypal-sdk";

/**
 * PayPal Checkout for one-time monthly payments.
 *
 * The browser only orchestrates the payment: order creation, capture and
 * verification all happen in server actions. A frontend success callback is
 * never proof of payment — the server checks the capture with PayPal first.
 *
 * Card payments use PayPal's embedded card fields (iframes inside our dialog)
 * so the buyer can enter card details without leaving the app. When card
 * fields are not eligible, the hosted card button remains as a fallback.
 */
export function PaypalCheckoutButton({
  dict,
  clientId,
  planId,
  sandbox = false,
  amountUsd,
  planName,
}: {
  dict: Dict;
  clientId: string | null;
  planId?: string;
  /** Show PayPal's sandbox guest-card flow for testing. */
  sandbox?: boolean;
  /** Optional amount shown in the card dialog. */
  amountUsd?: number;
  /** Optional plan name shown in the card dialog. */
  planName?: string;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hostedCardRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [cardMode, setCardMode] = useState<"none" | "fields" | "hosted">("none");
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let paypalInstance: PaypalButtonsInstance | null = null;
    let hostedCardInstance: PaypalButtonsInstance | null = null;
    const container = containerRef.current;
    const hostedCardContainer = hostedCardRef.current;

    function buttonsConfig(fundingSource?: string): {
      fundingSource?: string;
      style: Record<string, string | number>;
      createOrder: () => Promise<string>;
      onApprove: (data: { orderID: string }) => Promise<void>;
      onCancel: () => void;
      onError: (error: unknown) => void;
    } {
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
      };
    }

    async function mount() {
      if (!clientId) {
        setState("error");
        return;
      }
      setState("loading");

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

        // Prefer embedded card fields. Creating an instance without rendering
        // fields is a side-effect-free eligibility probe.
        let cardFieldsEligible = false;
        if (sdk.CardFields) {
          try {
            cardFieldsEligible = sdk
              .CardFields({
                createOrder: async () => "",
                onApprove: () => {},
                onError: () => {},
              })
              .isEligible();
          } catch (error) {
            console.warn("[paypal] card fields not eligible:", error);
          }
        }

        if (!cancelled) setCardMode(cardFieldsEligible ? "fields" : "none");

        // Fallback: PayPal's hosted card button (still requires a PayPal
        // hosted page, but keeps card payments available).
        if (!cardFieldsEligible && hostedCardContainer) {
          hostedCardContainer.innerHTML = "";
          try {
            const candidate = sdk.Buttons(
              buttonsConfig(sdk.FUNDING?.CARD ?? "card")
            );
            if (candidate.isEligible?.() === false) {
              throw new Error("card funding not eligible");
            }
            await candidate.render(hostedCardContainer);
            hostedCardInstance = candidate;
            if (!cancelled) setCardMode("hosted");
            rendered = true;
          } catch (error) {
            console.warn("[paypal] hosted card button unavailable:", error);
            hostedCardContainer.innerHTML = "";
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
        hostedCardInstance?.close?.();
      } catch {
        // ignore cleanup errors
      }
      if (container) container.innerHTML = "";
      if (hostedCardContainer) hostedCardContainer.innerHTML = "";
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

      {cardMode === "fields" ? (
        <div className="grid gap-2">
          <div className="flex items-center gap-2" aria-hidden>
            <span className="bg-border h-px flex-1" />
            <span className="text-muted-foreground text-[10px] font-medium">
              {dict.billing.orPayWithCard}
            </span>
            <span className="bg-border h-px flex-1" />
          </div>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => setDialogOpen(true)}
            disabled={state !== "ready"}
          >
            <CreditCard className="size-4" />
            {dict.billing.payByCard}
          </Button>
        </div>
      ) : null}

      {/* Kept mounted in a stable position so the hosted card button can be
          rendered once and only toggled visible. */}
      <div className={cardMode === "hosted" ? "grid gap-2" : "hidden"}>
        <div className="flex items-center gap-2" aria-hidden>
          <span className="bg-border h-px flex-1" />
          <span className="text-muted-foreground text-[10px] font-medium">
            {dict.billing.orPayWithCard}
          </span>
          <span className="bg-border h-px flex-1" />
        </div>
        <div ref={hostedCardRef} className="min-h-11" dir="ltr" />
      </div>

      {state === "loading" ? (
        <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
          <Loader2 className="size-3.5 animate-spin" />
          {dict.billing.loadingPaypal}
        </span>
      ) : null}

      <PaypalCardDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        dict={dict}
        clientId={clientId}
        sandbox={sandbox}
        planId={planId}
        amountUsd={amountUsd}
        planName={planName}
      />
    </div>
  );
}
