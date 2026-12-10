"use client";

import { Loader2, Smartphone } from "lucide-react";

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

/** The customer info the SMS dialog needs; either an order's customer or null. */
export type SmsRecipient = {
  name: string;
  phone: string | null;
} | null;

/**
 * Confirmation before opening the phone's SMS app for an order.
 * Shared by both SMS flows: the "order ready" message and the 30-day warning.
 */
export function SendSmsDialog({
  dict,
  open,
  customer,
  body,
  pending,
  onClose,
  onConfirm,
}: {
  dict: Dict;
  open: boolean;
  customer: SmsRecipient;
  body: string;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const o = dict.orders;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => !next && !pending && onClose()}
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

        <div className="grid gap-1.5">
          <div className="grid gap-1.5 rounded-xl border bg-muted/50 p-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{o.customer}</span>
              <span className="font-medium break-words text-end">
                {customer?.name ?? o.customerIdRequired}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-1.5">
              <span className="text-muted-foreground">
                {o.notifyPhoneLabel}
              </span>
              <span dir="ltr" className="font-medium tabular-nums text-end">
                {customer?.phone}
              </span>
            </div>
          </div>
          <div className="rounded-xl border bg-muted/50 p-3 text-xs leading-relaxed">
            {body}
          </div>
        </div>

        <AlertDialogFooter className="flex-row gap-2 sm:flex-row sm:justify-end">
          <AlertDialogCancel disabled={pending}>{o.cancel}</AlertDialogCancel>
          <AlertDialogAction
            variant="success"
            className="bg-violet-600 text-white shadow-violet-600/25 hover:bg-violet-700 hover:text-white"
            disabled={pending}
            onClick={onConfirm}
          >
            {pending ? <Loader2 className="animate-spin" /> : <Smartphone />}
            {pending ? o.smsSending : o.smsConfirmSend}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
