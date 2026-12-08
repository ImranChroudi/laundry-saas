"use client";

import {
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { createOnlineOrderAction } from "@/actions/store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "cn";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { StoreService } from "@/lib/store";

type Fulfillment = "pickup" | "delivery";

function todayInput() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

export function OnlineOrderForm({
  dict,
  slug,
  services,
  offersDelivery,
  deliveryFee,
  minOrder,
}: {
  dict: Dict;
  slug: string;
  services: StoreService[];
  offersDelivery: boolean;
  deliveryFee: number;
  minOrder: number;
}) {
  const o = dict.store.public.order;
  const [pending, startTransition] = useTransition();

  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [fulfillment, setFulfillment] = useState<Fulfillment>("pickup");
  const [address, setAddress] = useState("");
  const [pickupDate, setPickupDate] = useState("");
  const [note, setNote] = useState("");
  const [success, setSuccess] = useState<{
    orderNumber: number;
    phone: string;
  } | null>(null);

  const selected = useMemo(
    () =>
      services
        .map((service) => ({
          service,
          quantity: quantities[service.id] ?? 0,
        }))
        .filter((item) => item.quantity > 0),
    [services, quantities]
  );

  const subtotal = selected.reduce(
    (sum, item) => sum + item.service.price * item.quantity,
    0
  );
  const fee = fulfillment === "delivery" ? deliveryFee : 0;
  const total = subtotal + fee;
  const belowMinimum = minOrder > 0 && selected.length > 0 && total < minOrder;

  function setQuantity(serviceId: string, quantity: number) {
    setQuantities((current) => {
      const next = { ...current };
      if (quantity <= 0) delete next[serviceId];
      else next[serviceId] = Math.min(quantity, 9_999);
      return next;
    });
  }

  function submit() {
    if (!name.trim() || name.trim().length < 2) {
      toast.error(o.nameRequired);
      return;
    }
    if (phone.replace(/\D/g, "").length < 10) {
      toast.error(o.phoneInvalid);
      return;
    }
    if (selected.length === 0) {
      toast.error(o.itemsRequired);
      return;
    }
    if (fulfillment === "delivery" && !address.trim()) {
      toast.error(o.addressRequired);
      return;
    }
    if (belowMinimum) {
      toast.error(o.minOrderError);
      return;
    }

    startTransition(async () => {
      const result = await createOnlineOrderAction({
        slug,
        customerName: name,
        customerPhone: phone,
        fulfillment,
        deliveryAddress: fulfillment === "delivery" ? address : null,
        pickupAt: pickupDate
          ? new Date(`${pickupDate}T12:00:00`).toISOString()
          : null,
        note: note || null,
        items: selected.map((item) => ({
          serviceId: item.service.id,
          quantity: item.quantity,
        })),
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      setSuccess({
        orderNumber: result.orderNumber,
        phone: result.normalizedPhone,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  if (success) {
    return (
      <Card className="mx-auto w-full max-w-xl">
        <CardContent className="grid place-items-center gap-4 py-12 text-center">
          <span className="bg-success/15 text-success grid size-14 place-items-center rounded-full">
            <CheckCircle2 className="size-7" />
          </span>
          <div className="grid gap-1">
            <h2 className="font-heading text-xl font-bold">
              {o.successTitle}
            </h2>
            <p className="text-muted-foreground text-sm">
              {o.successDescription}
            </p>
          </div>
          <div className="bg-muted/50 grid gap-1 rounded-xl px-6 py-4">
            <span className="text-muted-foreground text-xs">
              {o.orderNumber}
            </span>
            <span
              dir="ltr"
              className="font-heading text-3xl font-bold tracking-wider"
            >
              #{success.orderNumber}
            </span>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href={`/store/${slug}/track?number=${success.orderNumber}`}>
                {o.trackNow}
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSuccess(null);
                setQuantities({});
                setNote("");
                setPickupDate("");
              }}
            >
              {o.newOrder}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="grid gap-5">
        {/* Customer */}
        <Card>
          <CardHeader>
            <CardTitle>{o.customerInfo}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="online-name">{o.name}</Label>
                <Input
                  id="online-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={o.namePlaceholder}
                  autoComplete="name"
                  maxLength={120}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="online-phone">{o.phone}</Label>
                <Input
                  id="online-phone"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder={o.phonePlaceholder}
                  inputMode="tel"
                  autoComplete="tel"
                  dir="ltr"
                  maxLength={30}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Services */}
        <Card>
          <CardHeader>
            <CardTitle>{o.items}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {services.map((service) => {
              const quantity = quantities[service.id] ?? 0;
              return (
                <div
                  key={service.id}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors",
                    quantity > 0 ? "border-primary/40 bg-primary/5" : ""
                  )}
                >
                  <div className="min-w-0 grid gap-0.5">
                    <span className="truncate text-sm font-medium">
                      {service.name}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {formatMoney(dict, service.price)} · {dict.store.public.perItem}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {quantity > 0 ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-8"
                          aria-label={`- ${service.name}`}
                          onClick={() => setQuantity(service.id, quantity - 1)}
                        >
                          {quantity === 1 ? (
                            <Trash2 className="size-4" />
                          ) : (
                            <Minus className="size-4" />
                          )}
                        </Button>
                        <span className="w-8 text-center text-sm font-semibold tabular-nums">
                          {quantity}
                        </span>
                      </>
                    ) : null}
                    <Button
                      type="button"
                      variant={quantity > 0 ? "outline" : "default"}
                      size="icon"
                      className="size-8"
                      aria-label={`+ ${service.name}`}
                      onClick={() => setQuantity(service.id, quantity + 1)}
                    >
                      <Plus className="size-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Fulfillment */}
        <Card>
          <CardHeader>
            <CardTitle>{o.fulfillment}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div
              className={cn(
                "grid gap-2",
                offersDelivery ? "sm:grid-cols-2" : "grid-cols-1"
              )}
            >
              <button
                type="button"
                onClick={() => setFulfillment("pickup")}
                className={cn(
                  "rounded-xl border p-3 text-start text-sm font-medium transition-colors",
                  fulfillment === "pickup"
                    ? "border-primary bg-primary/5 text-foreground"
                    : "text-muted-foreground hover:bg-muted/50"
                )}
              >
                {o.pickup}
              </button>
              {offersDelivery ? (
                <button
                  type="button"
                  onClick={() => setFulfillment("delivery")}
                  className={cn(
                    "rounded-xl border p-3 text-start text-sm font-medium transition-colors",
                    fulfillment === "delivery"
                      ? "border-primary bg-primary/5 text-foreground"
                      : "text-muted-foreground hover:bg-muted/50"
                  )}
                >
                  {o.delivery}
                </button>
              ) : null}
            </div>

            {fulfillment === "delivery" ? (
              <div className="grid gap-1.5">
                <Label htmlFor="online-address">{o.address}</Label>
                <Textarea
                  id="online-address"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder={o.addressPlaceholder}
                  rows={2}
                  maxLength={500}
                />
              </div>
            ) : null}

            <div className="grid gap-1.5">
              <Label htmlFor="online-pickup">{o.pickupDate}</Label>
              <Input
                id="online-pickup"
                type="date"
                min={todayInput()}
                value={pickupDate}
                onChange={(event) => setPickupDate(event.target.value)}
              />
              <p className="text-muted-foreground text-xs">{o.pickupDateHint}</p>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="online-note">{o.notes}</Label>
              <Textarea
                id="online-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={o.notesPlaceholder}
                rows={3}
                maxLength={1000}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Summary */}
      <div className="grid content-start gap-3 lg:sticky lg:top-[73px]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShoppingBag className="text-primary size-4" />
              {o.total}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {selected.length === 0 ? (
              <p className="text-muted-foreground text-sm">{o.emptyItems}</p>
            ) : (
              <div className="grid gap-2">
                {selected.map((item) => (
                  <div
                    key={item.service.id}
                    className="flex items-start justify-between gap-2 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{item.service.name}</span>
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {item.quantity} × {formatMoney(dict, item.service.price)}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatMoney(dict, item.service.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-1.5 border-t pt-3 text-sm">
              {fulfillment === "delivery" ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{o.deliveryFee}</span>
                  <span className="tabular-nums">{formatMoney(dict, fee)}</span>
                </div>
              ) : null}
              <div className="flex justify-between text-base font-bold">
                <span>{o.total}</span>
                <span className="tabular-nums">{formatMoney(dict, total)}</span>
              </div>
            </div>

            {minOrder > 0 ? (
              <p
                className={cn(
                  "text-xs",
                  belowMinimum ? "text-destructive" : "text-muted-foreground"
                )}
              >
                {o.minOrderHint.replace("{amount}", formatMoney(dict, minOrder))}
              </p>
            ) : null}

            <Button
              type="button"
              onClick={submit}
              disabled={pending}
              className="w-full"
            >
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ShoppingBag className="size-4" />
              )}
              {pending ? o.submitting : o.submit}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
