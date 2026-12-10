"use client";

import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
  Smartphone,
  TriangleAlert,
  Truck,
  UserRound,
} from "lucide-react";

import type { OrderListItem as Order } from "@/actions/orders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { formatCustomerNumber, formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

import {
  STATUS_VARIANTS,
  formatDateTime,
  mapsUrl,
  orderIsFinished,
  regularizePhone,
  storageWarningAmount,
} from "./order-utils";

/** Read-only details of one order, opened from the orders list. */
export function OrderDetailDialog({
  dict,
  order,
  lateEnabled,
  finishing,
  smsBody,
  employeePhone,
  onClose,
  onMarkFinished,
  onWarn,
}: {
  dict: Dict;
  order: Order | null;
  lateEnabled: boolean;
  finishing: boolean;
  smsBody: string;
  employeePhone: string | null;
  onClose: () => void;
  onMarkFinished: () => void;
  onWarn: () => void;
}) {
  return (
    <Dialog open={order !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        {order ? (
          <OrderDetailContent
            dict={dict}
            order={order}
            lateEnabled={lateEnabled}
            finishing={finishing}
            smsBody={smsBody}
            employeePhone={employeePhone}
            onMarkFinished={onMarkFinished}
            onWarn={onWarn}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function OrderDetailContent({
  dict,
  order,
  lateEnabled,
  onMarkFinished,
  finishing,
  smsBody,
  employeePhone,
  onWarn,
}: {
  dict: Dict;
  order: Order;
  lateEnabled: boolean;
  onMarkFinished: () => void;
  finishing: boolean;
  smsBody: string;
  employeePhone: string | null;
  onWarn: () => void;
}) {
  const o = dict.orders;
  const statusVariant = STATUS_VARIANTS[order.status] ?? "outline";
  const statusLabel =
    (o.statuses as Record<string, string>)[order.status] ?? order.status;
  const phone = order.customers?.phone;
  const paymentLabel = (method: string | null) =>
    method === "card"
      ? o.paymentMethodCard
      : method === "other"
        ? o.paymentMethodOther
        : o.paymentMethodCash;
  const old = order.is_old;
  const warned = order.customer_warned_at !== null;
  const warningAmount = storageWarningAmount(order.days_old);

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex flex-wrap items-center gap-2 text-lg">
          <span className="font-mono">#{order.order_number}</span>
          <Badge variant={statusVariant}>{statusLabel}</Badge>
          {order.source === "online" ? (
            <Badge variant="info" className="gap-1">
              <Globe className="size-3" />
              {o.onlineOrder}
            </Badge>
          ) : null}
          <Badge variant={order.paid ? "success" : "secondary"}>
            {order.paid ? o.paid : o.unpaid}
          </Badge>
          {lateEnabled && order.is_late ? (
            <Badge variant="destructive" className="gap-1">
              <Clock className="size-3" />
              {o.late}
            </Badge>
          ) : null}
        </DialogTitle>
        <div>
          <p className="flex flex-wrap items-center gap-1.5 font-medium">
            {order.customers ? order.customers.name : o.customerIdRequired}
            {order.customers?.customer_number != null && (
              <span
                dir="ltr"
                className="text-muted-foreground font-mono text-xs tabular-nums"
              >
                #{formatCustomerNumber(order.customers.customer_number)}
              </span>
            )}
          </p>
          <p className="text-muted-foreground flex items-center gap-1 text-xs">
            <CalendarDays className="size-3.5" />
            {formatDateTime(dict, order.created_at)}
          </p>
        </div>
      </DialogHeader>

      {phone ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/50 p-3">
          <span dir="ltr" className="text-start text-sm font-medium">
            {phone}
          </span>
          <div className="ms-auto flex items-center gap-1.5">
            <Button asChild variant="outline" size="sm">
              <a href={`tel:${phone.replace(/\s+/g, "")}`}>
                <Phone />
                {o.call}
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a
                href={`https://wa.me/${regularizePhone(phone)}?text=${encodeURIComponent(smsBody)}`}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle />
                {o.whatsapp}
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a
                href={`sms:${regularizePhone(phone)}?body=${encodeURIComponent(smsBody)}`}
                title={o.sendSms}
              >
                <Smartphone />
                {o.sendSms}
              </a>
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">{o.noPhone}</p>
      )}

      {order.customer_note ? (
        <div className="border-info/40 bg-info/10 grid gap-1 rounded-xl border p-3">
          <p className="text-info flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide">
            <MessageCircle className="size-3.5" />
            {o.customerNote}
          </p>
          <p className="text-sm whitespace-pre-line">{order.customer_note}</p>
        </div>
      ) : null}

      {old ? (
        <div className="grid gap-1.5 rounded-xl border border-destructive/50 bg-destructive/10 p-3">
          <p className="text-destructive flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide">
            <TriangleAlert className="size-3.5" />
            {o.warningInfoPanel}
          </p>
          <div className="grid gap-1 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{o.daysOld.replace("{days}", String(order.days_old))}</span>
              <Badge variant="destructive">{o.oldOrder}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>{o.storageFee}</span>
              <span className="font-bold tabular-nums" dir="ltr">
                +{warningAmount} {o.currency}
              </span>
            </div>
            <p className="text-muted-foreground text-xs">{o.warnStoragePolicy.replace("{amount}", String(warningAmount)).replace("{currency}", o.currency)}</p>
            <div className="text-muted-foreground flex items-center justify-between border-t border-destructive/30 pt-1 text-xs">
              <span>{o.warnedOn}</span>
              <span className="font-medium">
                {warned
                  ? formatDateTime(dict, order.customer_warned_at)
                  : o.notWarnedYet}
              </span>
            </div>
          </div>
          {!warned ? (
            <Button variant="destructive" size="sm" onClick={onWarn} className="justify-start">
              <BellRing />
              {o.warnCustomer}
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={onWarn} className="text-destructive justify-start hover:text-destructive">
              <BellRing />
              {o.alreadyWarnedReset}
            </Button>
          )}
        </div>
      ) : null}

      <div className="grid gap-1.5">
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide">
          <ShoppingBag className="size-3.5" />
          {o.items} ({order.order_items?.length ?? 0})
        </p>
        {(order.order_items ?? []).length > 0 ? (
          <div className="grid gap-2">
            {(order.order_items ?? []).map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-lg border p-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.service_name}</p>
                  <p className="text-muted-foreground text-xs">
                    {o.orderTable.quantity}: {item.quantity}
                    {item.serial_number != null
                      ? ` · ${o.orderTable.serial}: ${item.serial_number}`
                      : ""}
                    {item.basket_numbers && item.basket_numbers.length > 0
                      ? ` · ${o.orderTable.baskets}: ${item.basket_numbers.join(", ")}`
                      : ""}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums" dir="ltr">
                  {formatMoney(dict, item.unit_price * item.quantity)}{" "}
                  <span className="text-muted-foreground text-xs font-normal">
                    {o.currency}
                  </span>
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">{o.empty}</p>
        )}
      </div>

      <div className="grid gap-1.5 rounded-xl border p-3">
        <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
          {o.orderInfo}
        </p>
        <div className="grid grid-cols-2 gap-1 text-sm">
          <span className="text-muted-foreground">{o.createdAt}</span>
          <span className="text-end">{formatDateTime(dict, order.created_at)}</span>
          {lateEnabled ? (
            <>
              <span className="text-muted-foreground">{o.pickupInfo}</span>
              <span
                className={
                  order.is_late
                    ? "text-destructive text-end font-medium"
                    : "text-end"
                }
              >
                {order.pickup_at
                  ? formatDateTime(dict, order.pickup_at)
                  : o.noPickup}
              </span>
            </>
          ) : null}
          <span className="text-muted-foreground">{o.orderNumber}</span>
          <span className="text-end font-mono">#{order.order_number}</span>
        </div>
        {order.employees ? (
          <div className="mt-1 grid grid-cols-2 gap-1 border-t border-border pt-2 text-sm">
            <span className="text-muted-foreground flex items-center gap-1">
              <UserRound className="size-3.5" />
              {o.employeeInfo}
            </span>
            <span className="text-end">{order.employees.name}</span>
            <span className="text-muted-foreground">{o.employeePhone}</span>
            <span className="text-end" dir="ltr">
              {employeePhone ? employeePhone : o.noPhone}
            </span>
          </div>
        ) : null}
      </div>

      <div className="grid gap-1.5 rounded-xl border p-3">
        <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
          {o.paymentInfo}
        </p>
        <div className="text-muted-foreground grid grid-cols-2 gap-1 text-sm">
          <span>{o.servicesTotal}</span>
          <span className="tabular-nums text-end" dir="ltr">
            {formatMoney(dict, order.subtotal)} {o.currency}
          </span>
          {order.delivery ? (
            <>
              <span>{o.deliveryPriceLabel}</span>
              <span className="tabular-nums text-end" dir="ltr">
                {formatMoney(dict, order.delivery_price)} {o.currency}
              </span>
            </>
          ) : null}
        </div>
        <Separator />
        <div className="flex items-center justify-between">
          <span className="font-medium">{o.totalAmount}</span>
          <span className="text-lg font-bold tabular-nums" dir="ltr">
            {formatMoney(dict, order.total_price)} {o.currency}
          </span>
        </div>
        <div className="text-muted-foreground text-xs">
          {o.paymentMethod}: {paymentLabel(order.payment_method)}
        </div>
      </div>

      {order.delivery && (order.pickup_address || order.delivery_address) ? (
        <div className="grid gap-2 rounded-xl border p-3 text-sm">
          {order.pickup_address ? (
            <div className="flex items-start gap-2">
              <Truck className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <div className="min-w-0">
                <p className="font-medium">{o.pickupLocation}</p>
                <p className="text-muted-foreground break-words">
                  {order.pickup_address}
                </p>
                {(() => {
                  const url = mapsUrl(order.pickup_lat, order.pickup_lng);
                  return url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
                    >
                      <MapPin className="size-3" />
                      {o.viewOnMap}
                      <ExternalLink className="size-3" />
                    </a>
                  ) : null;
                })()}
              </div>
            </div>
          ) : null}

          {order.delivery_address ? (
            <div className="flex items-start gap-2">
              <MapPin className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <div className="min-w-0">
                <p className="font-medium">{o.deliveryInfo}</p>
                <p className="text-muted-foreground break-words">
                  {order.delivery_address}
                </p>
                {(() => {
                  const url = mapsUrl(order.delivery_lat, order.delivery_lng);
                  return url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
                    >
                      <MapPin className="size-3" />
                      {o.viewOnMap}
                      <ExternalLink className="size-3" />
                    </a>
                  ) : null;
                })()}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {order.completed_at ? (
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <CheckCircle2 className="text-success size-3.5" />
          {o.completedAt}: {formatDateTime(dict, order.completed_at)}
        </p>
      ) : null}

      {!orderIsFinished(order.status) ? (
        <DialogFooter className="flex-row justify-end gap-2">
          <Button
            variant="success"
            disabled={finishing}
            onClick={onMarkFinished}
          >
            {finishing ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
            {o.markFinished}
          </Button>
        </DialogFooter>
      ) : (
        <DialogFooter className="flex-row justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline">{o.cancel}</Button>
          </DialogClose>
        </DialogFooter>
      )}
    </>
  );
}
