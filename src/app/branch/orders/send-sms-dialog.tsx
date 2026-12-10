"use client";

import { Loader2, Smartphone } from "lucide-react";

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
import type { Dict } from "@/lib/i18n/dictionaries";

/**
 * Confirmation before opening the phone's SMS app for an order.
 * Shared by both SMS flows: the "order ready" message and the 30-day warning.
 */
export function SendSmsDialog({
  dict,
  open,
  order,
  message,
  sending,
  onClose,
  onConfirm,
}: {
  dict: Dict;
  open: boolean;
  order: Order | null;
  message: string;
  sending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const o = dict.orders;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => !next && !sending && onClose()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Smartphone className="size-5 text-primary" />
            {o.sendSms}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {o.smsConfirmDescription}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {order ? (
          <div className="grid gap-1.5">
            <div className="grid gap-1.5 rounded-xl border bg-muted/50 p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{o.customer}</span>
                <span className="font-medium break-words text-end">
                  {order.customers?.name ?? o.customerIdRequired}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-1.5">
                <span className="text-muted-foreground">
                  {o.notifyPhoneLabel}
                </span>
                <span dir="ltr" className="font-medium tabular-nums text-end">
                  {order.customers?.phone}
                </span>
              </div>
            </div>
            <div className="rounded-xl border bg-muted/50 p-3 text-xs leading-relaxed">
              {message}
            </div>
          </div>
        ) : null}

        <AlertDialogFooter className="flex-row gap-2 sm:flex-row sm:justify-end">
          <AlertDialogCancel disabled={sending}>{o.cancel}</AlertDialogCancel>
          <AlertDialogAction
            variant="success"
            className="bg-violet-600 text-white shadow-violet-600/25 hover:bg-violet-700 hover:text-white"
            disabled={sending}
            onClick={onConfirm}
          >
            {sending ? <Loader2 className="animate-spin" /> : <Smartphone />}
            {sending ? o.smsSending : o.smsConfirmSend}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
