"use client";

import { Loader2, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  capturePaypalOrderAction,
  createPaypalOrderAction,
} from "@/actions/billing";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatUsd } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

import {
  loadPaypalSdk,
  type PaypalCardFieldsInstance,
} from "./paypal-sdk";

type CardFormState = "loading" | "ready" | "unavailable" | "error";

const FIELD_STYLE = {
  input: {
    "font-size": "14px",
    "font-family": "inherit",
    color: "#111827",
  },
  ".invalid": { color: "#dc2626" },
};

/**
 * Embedded credit/debit card form (PayPal Advanced Credit & Debit Card
 * payments). Card data is entered inside PayPal-hosted iframes, so it never
 * touches our DOM or servers. 3D Secure is handled by the SDK before
 * `onApprove`; the order is captured and verified server-side afterwards.
 */
export function PaypalCardDialog({
  open,
  onOpenChange,
  dict,
  clientId,
  sandbox,
  planId,
  amountUsd,
  planName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dict: Dict;
  clientId: string | null;
  sandbox: boolean;
  planId?: string;
  amountUsd?: number;
  planName?: string;
}) {
  const router = useRouter();
  const nameRef = useRef<HTMLDivElement | null>(null);
  const numberRef = useRef<HTMLDivElement | null>(null);
  const expiryRef = useRef<HTMLDivElement | null>(null);
  const cvvRef = useRef<HTMLDivElement | null>(null);
  const cardFieldsRef = useRef<PaypalCardFieldsInstance | null>(null);
  const [state, setState] = useState<CardFormState>("loading");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !clientId) return;

    let cancelled = false;

    async function mount() {
      setSubmitting(false);
      setState("loading");
      try {
        const sdk = await loadPaypalSdk(clientId as string, sandbox);
        if (cancelled) return;

        if (!sdk.CardFields) {
          setState("unavailable");
          return;
        }

        const cardFields = sdk.CardFields({
          createOrder: async () => {
            const result = await createPaypalOrderAction({
              method: "card",
              ...(planId ? { planId } : {}),
            });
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
              setSubmitting(false);
              return;
            }
            toast.success(dict.billing.paymentSuccess);
            setSubmitting(false);
            onOpenChange(false);
            router.refresh();
          },
          onError: (error) => {
            console.error("[paypal] card fields error:", error);
            setSubmitting(false);
            const name = (error as { name?: string } | null)?.name;
            toast.error(
              name === "INSTRUMENT_DECLINED"
                ? dict.billing.cardDeclined
                : dict.billing.paymentFailed
            );
          },
          style: FIELD_STYLE,
        });

        if (!cardFields.isEligible()) {
          setState("unavailable");
          return;
        }
        cardFieldsRef.current = cardFields;

        cardFields
          .NameField({ placeholder: dict.billing.cardNamePlaceholder })
          .render(nameRef.current as HTMLElement);
        cardFields
          .NumberField({ placeholder: dict.billing.cardNumberPlaceholder })
          .render(numberRef.current as HTMLElement);
        cardFields
          .ExpiryField()
          .render(expiryRef.current as HTMLElement);
        cardFields.CVVField().render(cvvRef.current as HTMLElement);

        setState("ready");
      } catch (error) {
        console.error("[paypal] card fields failed to initialise:", error);
        if (!cancelled) setState("error");
      }
    }

    void mount();

    return () => {
      cancelled = true;
      cardFieldsRef.current = null;
    };
  }, [open, clientId, sandbox, planId, dict, router, onOpenChange]);

  const handleSubmit = useCallback(async () => {
    const cardFields = cardFieldsRef.current;
    if (!cardFields) return;

    setSubmitting(true);
    try {
      const formState = await cardFields.getState();
      if (!formState.isFormValid) {
        toast.error(dict.billing.cardIncomplete);
        setSubmitting(false);
        return;
      }
      // `onApprove` captures the order once the SDK has submitted the card
      // (including any 3DS challenge).
      await cardFields.submit();
    } catch (error) {
      console.error("[paypal] card submit failed:", error);
      setSubmitting(false);
      const name = (error as { name?: string } | null)?.name;
      toast.error(
        name === "INSTRUMENT_DECLINED"
          ? dict.billing.cardDeclined
          : dict.billing.paymentFailed
      );
    }
  }, [dict]);

  const formattedAmount =
    typeof amountUsd === "number" ? formatUsd(dict, amountUsd) : null;
  const payLabel = formattedAmount
    ? dict.billing.payAmount.replace("{amount}", formattedAmount)
    : dict.billing.payNow;
  const formHidden = state === "unavailable" || state === "error";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{dict.billing.cardDialogTitle}</DialogTitle>
          <DialogDescription>
            {dict.billing.cardDialogDescription}
          </DialogDescription>
        </DialogHeader>

        {formattedAmount ? (
          <div className="flex items-center justify-between rounded-xl border bg-muted/40 px-3 py-2 text-sm">
            <span className="text-muted-foreground">
              {planName ?? dict.billing.currentPlan}
            </span>
            <span className="font-medium">{formattedAmount}</span>
          </div>
        ) : null}

        {state === "unavailable" ? (
          <p className="text-muted-foreground text-sm">
            {dict.billing.cardNotEligible}
          </p>
        ) : null}

        {state === "error" ? (
          <p className="text-muted-foreground text-sm">
            {dict.billing.paypalUnavailable}
          </p>
        ) : null}

        <div className={formHidden ? "hidden" : "grid gap-3"}>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium" htmlFor="paypal-card-name">
              {dict.billing.cardNameLabel}
            </label>
            <div
              id="paypal-card-name"
              ref={nameRef}
              dir="ltr"
              className="border-input bg-transparent min-h-11 overflow-hidden rounded-lg border"
            />
          </div>

          <div className="grid gap-1.5">
            <label
              className="text-sm font-medium"
              htmlFor="paypal-card-number"
            >
              {dict.billing.cardNumberLabel}
            </label>
            <div
              id="paypal-card-number"
              ref={numberRef}
              dir="ltr"
              className="border-input bg-transparent min-h-11 overflow-hidden rounded-lg border"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <label
                className="text-sm font-medium"
                htmlFor="paypal-card-expiry"
              >
                {dict.billing.cardExpiryLabel}
              </label>
              <div
                id="paypal-card-expiry"
                ref={expiryRef}
                dir="ltr"
                className="border-input bg-transparent min-h-11 overflow-hidden rounded-lg border"
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium" htmlFor="paypal-card-cvv">
                {dict.billing.cardCvvLabel}
              </label>
              <div
                id="paypal-card-cvv"
                ref={cvvRef}
                dir="ltr"
                className="border-input bg-transparent min-h-11 overflow-hidden rounded-lg border"
              />
            </div>
          </div>

          {state === "loading" ? (
            <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
              <Loader2 className="size-3.5 animate-spin" />
              {dict.billing.loadingPaypal}
            </span>
          ) : null}
        </div>

        <p className="text-muted-foreground flex items-start gap-1.5 text-[11px] leading-relaxed">
          <Lock className="mt-0.5 size-3.5 shrink-0" />
          {dict.billing.securePaymentNote}
        </p>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            {dict.billing.cancel}
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={state !== "ready" || submitting}
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {dict.billing.processingPayment}
              </>
            ) : (
              payLabel
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
