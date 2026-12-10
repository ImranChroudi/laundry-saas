"use client";

import { CheckCircle2, Loader2 } from "lucide-react";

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
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

/** Confirmation before marking an order as finished (and paying it if unpaid). */
export function FinishOrderDialog({
  dict,
  order,
  finishing,
  onClose,
  onConfirm,
}: {
  dict: Dict;
  order: Order | null;
  finishing: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const o = dict.orders;

  return (
    <AlertDialog
      open={order !== null}
      onOpenChange={(open) => !open && !finishing && onClose()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" />
            {order
              ? o.markFinishedTitle.replace(
                  "{number}",
                  order.order_number.toString()
                )
              : ""}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {o.markFinishedDescription}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {order ? (
          <div className="grid gap-1.5 rounded-xl border bg-muted/50 p-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{o.customer}</span>
              <span className="font-medium break-words text-end">
                {order.customers ? order.customers.name : o.customerIdRequired}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-1.5">
              <span className="text-muted-foreground">{o.totalAmount}</span>
              <span className="font-bold tabular-nums" dir="ltr">
                {formatMoney(dict, order.total_price)} {o.currency}
              </span>
            </div>
          </div>
        ) : null}

        <AlertDialogFooter className="flex-row gap-2 sm:flex-row sm:justify-end">
          <AlertDialogCancel disabled={finishing}>{o.cancel}</AlertDialogCancel>
          <AlertDialogAction
            variant="success"
            disabled={finishing}
            onClick={onConfirm}
          >
            {finishing ? (
              <Loader2 className="animate-spin" />
            ) : (
              <CheckCircle2 />
            )}
            {o.markFinished}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
