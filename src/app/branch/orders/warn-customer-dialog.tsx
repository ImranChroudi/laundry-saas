"use client";

import {
  BellRing,
  Loader2,
  MessageCircle,
  Smartphone,
  TriangleAlert,
} from "lucide-react";

import type { OrderListItem as Order } from "@/actions/orders";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Dict } from "@/lib/i18n/dictionaries";

import { formatDateTime, storageWarningAmount } from "./order-utils";

/**
 * 30-day (old order) customer warning: shows the storage fee, the message in
 * the chosen language, and lets the user send it by WhatsApp/SMS or record it
 * without sending. The SMS confirm step stays in the parent list.
 */
export function WarnCustomerDialog({
  dict,
  order,
  warning,
  warnLang,
  warnBody,
  onClose,
  onLangChange,
  onWhatsApp,
  onSms,
  onConfirm,
}: {
  dict: Dict;
  order: Order | null;
  warning: boolean;
  warnLang: "ar" | "fr";
  warnBody: string;
  onClose: () => void;
  onLangChange: (lang: "ar" | "fr") => void;
  onWhatsApp: () => void;
  onSms: () => void;
  onConfirm: () => void;
}) {
  const o = dict.orders;

  return (
    <AlertDialog
      open={order !== null}
      onOpenChange={(open) => !open && !warning && onClose()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2 text-destructive">
            <TriangleAlert />
            {order
              ? o.warnCustomerTitle
                  .replace("{days}", String(order.days_old))
                  .replace("{number}", order.order_number.toString())
              : ""}
          </AlertDialogTitle>
          <AlertDialogDescription>{o.warnCustomerDescription}</AlertDialogDescription>
        </AlertDialogHeader>

        {order ? (
          <div className="grid gap-2">
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3">
              <p className="flex items-center justify-between text-sm font-medium">
                <span>{o.storageFee}</span>
                <span className="text-destructive font-bold tabular-nums" dir="ltr">
                  +{storageWarningAmount(order.days_old)} {o.currency}
                </span>
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                {o.warnStoragePolicy
                  .replace("{amount}", String(storageWarningAmount(order.days_old)))
                  .replace("{currency}", o.currency)}
              </p>
            </div>
            <div className="grid gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-muted-foreground text-xs">
                  {o.warnLangLabel}
                </p>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={warnLang === "ar" ? "default" : "outline"}
                    className="h-8 px-3"
                    onClick={() => onLangChange("ar")}
                  >
                    {o.warnLangAr}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={warnLang === "fr" ? "default" : "outline"}
                    className="h-8 px-3"
                    onClick={() => onLangChange("fr")}
                  >
                    {o.warnLangFr}
                  </Button>
                </div>
              </div>
              <div className="rounded-xl border bg-muted/50 p-3 text-xs leading-relaxed">
                {warnBody}
              </div>
            </div>
            {order.customer_warned_at ? (
              <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <BellRing className="size-3.5" />
                {o.warnedOn}: {formatDateTime(dict, order.customer_warned_at)}
              </p>
            ) : null}
            {order.customers?.phone ? (
              <div className="grid gap-2 border-t pt-2">
                <p className="text-muted-foreground text-xs">
                  {o.warnSendHint}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={warning}
                    className="h-9 border-transparent bg-[#25D366] text-white shadow-sm shadow-emerald-600/25 hover:bg-[#1DB954] hover:text-white"
                    onClick={onWhatsApp}
                  >
                    <MessageCircle />
                    {o.whatsapp}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={warning}
                    className="h-9 border-transparent bg-violet-600 text-white shadow-sm shadow-violet-600/25 hover:bg-violet-700 hover:text-white"
                    onClick={onSms}
                  >
                    <Smartphone />
                    {o.sendSms}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <AlertDialogFooter className="flex-row gap-2 sm:flex-row sm:justify-end">
          <AlertDialogCancel disabled={warning}>{o.cancel}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={warning}
            onClick={onConfirm}
          >
            {warning ? <Loader2 className="animate-spin" /> : <BellRing />}
            {order?.customer_warned_at ? o.alreadyWarnedReset : o.warnConfirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
