"use client";

import {
  Check,
  CircleDot,
  Clock,
  Loader2,
  MapPin,
  Phone,
  Search,
  Truck,
} from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { lookupOnlineOrderAction, type TrackedOrder } from "@/actions/store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "cn";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

const STATUS_VARIANT: Record<
  string,
  "success" | "warning" | "info" | "destructive" | "secondary"
> = {
  pending: "warning",
  in_progress: "info",
  ready: "info",
  completed: "success",
  cancelled: "destructive",
};

function formatDate(dict: Dict, iso: string | null) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(dict.branches.dateLocale, {
      dateStyle: "medium",
      timeStyle: iso.includes("T") ? "short" : undefined,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function TrackOrderForm({
  dict,
  slug,
  initialNumber,
  initialPhone,
  storePhone,
}: {
  dict: Dict;
  slug: string;
  initialNumber: string;
  initialPhone: string;
  storePhone: string | null;
}) {
  const t = dict.store.public.track;
  const [orderNumber, setOrderNumber] = useState(initialNumber);
  const [phone, setPhone] = useState(initialPhone);
  const [pending, startTransition] = useTransition();
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [searched, setSearched] = useState(false);

  function statusLabel(status: string) {
    switch (status) {
      case "completed":
        return t.statusCompleted;
      case "ready":
        return t.statusReady;
      case "cancelled":
        return t.statusCancelled;
      default:
        return t.statusPending;
    }
  }

  function search() {
    const parsed = Number(orderNumber);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error(t.notFound);
      return;
    }
    startTransition(async () => {
      const result = await lookupOnlineOrderAction({
        slug,
        orderNumber: parsed,
        phone,
      });
      setSearched(true);
      if (!result.ok) {
        setOrder(null);
        toast.error(result.error);
        return;
      }
      setOrder(result.order);
    });
  }

  const steps = order
    ? [
        { label: t.stepReceived, done: true },
        {
          label: t.stepReady,
          done: order.status === "ready" || order.status === "completed",
        },
        { label: t.stepCompleted, done: order.status === "completed" },
      ]
    : [];

  return (
    <div className="grid gap-5">
      <Card>
        <CardContent className="grid gap-4 p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="track-number">{t.orderNumber}</Label>
              <Input
                id="track-number"
                value={orderNumber}
                onChange={(event) => setOrderNumber(event.target.value)}
                inputMode="numeric"
                dir="ltr"
                placeholder="123"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="track-phone">{t.phone}</Label>
              <Input
                id="track-phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                inputMode="tel"
                dir="ltr"
                placeholder={dict.store.public.order.phonePlaceholder}
              />
            </div>
          </div>
          <Button type="button" onClick={search} disabled={pending}>
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Search className="size-4" />
            )}
            {pending ? t.searching : t.submit}
          </Button>
        </CardContent>
      </Card>

      {searched && !order ? (
        <Card>
          <CardContent className="text-muted-foreground p-8 text-center text-sm">
            {t.notFound}
          </CardContent>
        </Card>
      ) : null}

      {order ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              #{order.orderNumber}
            </CardTitle>
            <Badge variant={STATUS_VARIANT[order.status] ?? "secondary"}>
              {statusLabel(order.status)}
            </Badge>
          </CardHeader>
          <CardContent className="grid gap-5">
            {/* Progress */}
            {order.status !== "cancelled" ? (
              <div className="flex items-center">
                {steps.map((step, index) => (
                  <div key={step.label} className="flex flex-1 items-center">
                    <div className="grid justify-items-center gap-1.5">
                      <span
                        className={cn(
                          "grid size-8 place-items-center rounded-full border-2",
                          step.done
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border text-muted-foreground"
                        )}
                      >
                        {step.done ? (
                          <Check className="size-4" />
                        ) : (
                          <CircleDot className="size-4" />
                        )}
                      </span>
                      <span
                        className={cn(
                          "text-center text-xs",
                          step.done
                            ? "text-foreground font-medium"
                            : "text-muted-foreground"
                        )}
                      >
                        {step.label}
                      </span>
                    </div>
                    {index < steps.length - 1 ? (
                      <span
                        className={cn(
                          "mx-1 mb-5 h-0.5 flex-1 rounded-full sm:mx-2",
                          steps[index + 1].done ? "bg-primary" : "bg-border"
                        )}
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {/* Meta */}
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <Clock className="text-muted-foreground size-4 shrink-0" />
                <span className="text-muted-foreground">{t.placedAt}:</span>
                <span>{formatDate(dict, order.createdAt)}</span>
              </div>
              <div className="flex items-center gap-2">
                {order.delivery ? (
                  <Truck className="text-muted-foreground size-4 shrink-0" />
                ) : (
                  <MapPin className="text-muted-foreground size-4 shrink-0" />
                )}
                <span className="text-muted-foreground">
                  {order.delivery ? t.deliveryTo : t.pickupAt}:
                </span>
                <span>
                  {order.delivery
                    ? order.deliveryAddress || t.pickupFromStore
                    : formatDate(dict, order.pickupAt)}
                </span>
              </div>
            </div>

            {/* Items */}
            <div className="grid gap-2 border-t pt-4">
              <p className="text-sm font-medium">{t.items}</p>
              {order.items.map((item, index) => (
                <div
                  key={`${item.name}-${index}`}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block truncate">{item.name}</span>
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {item.quantity} × {formatMoney(dict, item.unitPrice)}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {formatMoney(dict, item.unitPrice * item.quantity)}
                  </span>
                </div>
              ))}
              <div className="mt-2 flex items-center justify-between border-t pt-3 text-base font-bold">
                <span>{t.total}</span>
                <span className="tabular-nums">{formatMoney(dict, order.total)}</span>
              </div>
            </div>

            {storePhone ? (
              <Button asChild variant="outline" size="sm" className="justify-self-start">
                <a href={`tel:${storePhone.replace(/[^\d+]/g, "")}`} dir="ltr">
                  <Phone className="size-4" />
                  {storePhone}
                </a>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
