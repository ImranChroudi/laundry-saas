"use client";

import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  Globe,
  MessageCircle,
  Pencil,
  Phone,
  ShoppingBasket,
  Smartphone,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";

import type { OrderListItem as Order } from "@/actions/orders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCustomerNumber, formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { buildWhatsAppUrl } from "@/lib/order-notification";

import {
  STATUS_STRIPES,
  STATUS_VARIANTS,
  formatDateTime,
  orderIsFinished,
  regularizePhone,
  storageWarningAmount,
} from "./order-utils";

/**
 * One order in the branch orders list. Presentation only: all state and
 * dialogs stay in `OrdersList`, which passes the relevant callbacks in.
 */
export function OrderCard({
  dict,
  order,
  lateEnabled,
  smsBody,
  onOpen,
  onWarn,
  onFinish,
  onSms,
}: {
  dict: Dict;
  order: Order;
  lateEnabled: boolean;
  smsBody: string;
  onOpen: () => void;
  onWarn: () => void;
  onFinish: () => void;
  onSms: () => void;
}) {
  const o = dict.orders;
  const statusVariant = STATUS_VARIANTS[order.status] ?? "outline";
  const statusLabel = (o.statuses as Record<string, string>)[order.status] ?? order.status;
  const old = order.is_old;
  const phone = order.customers?.phone;
  const warned = order.customer_warned_at !== null;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen();
      }}
      className={cn(
        "animate-fade-in-up shadow-card hover:shadow-card-hover group relative flex cursor-pointer flex-col gap-3 overflow-hidden rounded-xl border bg-card p-4 transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        old ? "border-destructive/40" : "hover:border-primary/25"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 start-0 w-1",
          STATUS_STRIPES[order.status] ?? "bg-border"
        )}
      />
      {/* HEADER: order number + customer */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid min-w-0">
          <span className="font-mono text-2xl font-bold tabular-nums leading-none">
            #{order.order_number}
          </span>
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-base font-semibold leading-snug break-words">
            {order.customers ? order.customers.name : o.customerIdRequired}
            {order.customers?.customer_number != null && (
              <span
                dir="ltr"
                className="text-muted-foreground font-mono text-xs font-normal tabular-nums"
              >
                #{formatCustomerNumber(order.customers.customer_number)}
              </span>
            )}
          </p>
          {phone ? (
            <p
              dir="ltr"
              className="text-muted-foreground mt-0.5 flex items-center gap-1.5 text-sm text-start"
            >
              <Phone className="size-3.5" />
              {phone}
            </p>
          ) : (
            <p className="text-muted-foreground mt-0.5 flex items-center gap-1.5 text-sm">
              <Phone className="size-3.5" />
              {o.noPhone}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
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
          {old ? (
            <Badge variant="destructive" className="gap-1">
              <TriangleAlert className="size-3" />
              {o.daysOld.replace("{days}", String(order.days_old))}
            </Badge>
          ) : null}
          {warned && !old ? (
            <Badge variant="destructive" className="gap-1">
              <BellRing className="size-3" />
              {o.warnedOn}
            </Badge>
          ) : null}
        </div>
      </div>

      {/* CONTENT: key order info */}
      <div className="grid gap-1.5 rounded-xl border bg-muted/40 p-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground flex items-center gap-1.5">
            <ShoppingBasket className="size-3.5" />
            {o.basketsLabel}
          </span>
          <span className="font-medium tabular-nums">
            {(order.order_items ?? [])
              .flatMap((item) => item.basket_numbers ?? [])
              .join(", ") || "—"}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground flex items-center gap-1.5">
            <CalendarDays className="size-3.5" />
            {o.createdAt}
          </span>
          <span className="font-medium tabular-nums">
            {new Date(order.created_at).toLocaleDateString(
              dict.branches.dateLocale || "ar-MA",
              {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              }
            )}
          </span>
        </div>
        {lateEnabled && order.pickup_at ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Clock className="size-3.5" />
              {o.pickupInfo}
            </span>
            <span
              className={
                order.is_late
                  ? "text-destructive font-medium tabular-nums"
                  : "font-medium tabular-nums"
              }
            >
              {formatDateTime(dict, order.pickup_at)}
            </span>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-1.5">
          <span className="text-muted-foreground">{o.totalAmount}</span>
          <span className="flex items-baseline gap-1 font-bold tabular-nums">
            {formatMoney(dict, order.total_price)}
            <span className="text-muted-foreground text-xs font-normal">
              {o.currency}
            </span>
          </span>
        </div>
      </div>

      {old ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">
          <p className="text-destructive flex items-center gap-1.5 font-semibold">
            <TriangleAlert className="size-4" />
            {o.warnAmountInfo
              .replace("{amount}", String(storageWarningAmount(order.days_old)))
              .replace("{currency}", o.currency)}
          </p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {o.warnStoragePolicy
              .replace("{amount}", String(storageWarningAmount(order.days_old)))
              .replace("{currency}", o.currency)}
          </p>
        </div>
      ) : null}

      {/* BOTTOM ACTION BAR */}
      <div
        className="flex flex-wrap items-center gap-2 border-t pt-3"
        onClick={(e) => e.stopPropagation()}
      >
        <Button variant="outline" size="lg" className="h-10 px-4" onClick={onOpen}>
          <Eye />
          {o.details}
        </Button>
        <Button variant="outline" size="lg" className="h-10 px-4" asChild>
          <Link href={`/branch/orders/new?edit=${order.id}`}>
            <Pencil />
            {o.edit}
          </Link>
        </Button>
        {phone ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-10 border-transparent bg-blue-600 text-white shadow-sm shadow-blue-600/25 hover:bg-blue-700 hover:text-white sm:h-9"
              asChild
            >
              <a href={`tel:${phone.replace(/\s+/g, "")}`}>
                <Phone />
                {o.call}
              </a>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-10 border-transparent bg-[#25D366] text-white shadow-sm shadow-emerald-600/25 hover:bg-[#1DB954] hover:text-white sm:h-9"
              asChild
            >
              <a
                href={buildWhatsAppUrl(regularizePhone(phone), smsBody)}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle />
                {o.whatsapp}
              </a>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-10 border-transparent bg-violet-600 text-white shadow-sm shadow-violet-600/25 hover:bg-violet-700 hover:text-white sm:h-9"
              onClick={onSms}
            >
              <Smartphone />
              {o.sendSms}
            </Button>
          </div>
        ) : null}
        {old ? (
          <Button
            variant={warned ? "outline" : "destructive"}
            size="lg"
            className="h-10 px-4"
            onClick={onWarn}
          >
            <BellRing />
            {warned ? o.alreadyWarnedReset : o.warnCustomer}
          </Button>
        ) : null}
        {!orderIsFinished(order.status) ? (
          <Button
            variant="success"
            size="lg"
            className="h-10 px-4 bg-emerald-600 hover:bg-emerald-700 text-emerald-50"
            onClick={onFinish}
          >
            <CheckCircle2 />
            {o.markFinished}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
