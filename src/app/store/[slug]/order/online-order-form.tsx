"use client";

import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { createOnlineOrderAction } from "@/actions/store";
import { Badge } from "@/components/ui/badge";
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
type Coords = { lat: number; lng: number };
type LocationTarget = "pickup" | "delivery";

function todayInput() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

function mapsUrl(coords: Coords) {
  return `https://maps.google.com/?q=${coords.lat},${coords.lng}`;
}

export function OnlineOrderForm({
  dict,
  slug,
  storeName,
  storeAddress,
  storeMapUrl,
  whatsapp,
  services,
  offersDelivery,
  deliveryFee,
  minOrder,
  initialFulfillment = "pickup",
}: {
  dict: Dict;
  slug: string;
  storeName: string;
  storeAddress: string;
  storeMapUrl: string | null;
  whatsapp: string | null;
  services: StoreService[];
  offersDelivery: boolean;
  deliveryFee: number;
  minOrder: number;
  initialFulfillment?: Fulfillment;
}) {
  const o = dict.store.public.order;
  const [pending, startTransition] = useTransition();

  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [fulfillment, setFulfillment] = useState<Fulfillment>(
    initialFulfillment
  );
  const [pickupAddress, setPickupAddress] = useState("");
  const [address, setAddress] = useState("");
  const [pickupCoords, setPickupCoords] = useState<Coords | null>(null);
  const [deliveryCoords, setDeliveryCoords] = useState<Coords | null>(null);
  const [locating, setLocating] = useState<LocationTarget | null>(null);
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

  function validate(): boolean {
    if (!name.trim() || name.trim().length < 2) {
      toast.error(o.nameRequired);
      return false;
    }
    if (phone.replace(/\D/g, "").length < 10) {
      toast.error(o.phoneInvalid);
      return false;
    }
    if (selected.length === 0) {
      toast.error(o.itemsRequired);
      return false;
    }
    if (fulfillment === "delivery" && !address.trim()) {
      toast.error(o.addressRequired);
      return false;
    }
    if (belowMinimum) {
      toast.error(o.minOrderError);
      return false;
    }
    return true;
  }

  function locate(target: LocationTarget) {
    if (!navigator.geolocation) {
      toast.error(o.locationNotSupported);
      return;
    }

    setLocating(target);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        if (target === "pickup") setPickupCoords(coords);
        else setDeliveryCoords(coords);
        setLocating(null);
        toast.success(o.locationCaptured);
      },
      () => {
        setLocating(null);
        toast.error(o.locationError);
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 }
    );
  }

  function submit() {
    if (!validate()) return;

    startTransition(async () => {
      const result = await createOnlineOrderAction({
        slug,
        customerName: name,
        customerPhone: phone,
        fulfillment,
        pickupAddress: fulfillment === "delivery" ? pickupAddress : null,
        deliveryAddress: fulfillment === "delivery" ? address : null,
        pickupLat: fulfillment === "delivery" ? pickupCoords?.lat : null,
        pickupLng: fulfillment === "delivery" ? pickupCoords?.lng : null,
        deliveryLat: fulfillment === "delivery" ? deliveryCoords?.lat : null,
        deliveryLng: fulfillment === "delivery" ? deliveryCoords?.lng : null,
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

  function buildWhatsAppMessage(): string {
    const lines: string[] = [
      `${o.whatsappIntro} — ${storeName}`,
      "",
      `${o.name}: ${name.trim()}`,
      `${o.phone}: ${phone.trim()}`,
      "",
      `${o.items}:`,
      ...selected.map(
        (item) =>
          `• ${item.service.name} × ${item.quantity} = ${formatMoney(
            dict,
            item.service.price * item.quantity
          )}`
      ),
      "",
      `${o.total}: ${formatMoney(dict, total)}`,
      `${o.fulfillment}: ${
        fulfillment === "delivery" ? o.delivery : o.pickup
      }`,
    ];

    if (fulfillment === "delivery") {
      if (pickupAddress.trim()) {
        lines.push(`${o.pickupAddress}: ${pickupAddress.trim()}`);
        if (pickupCoords) lines.push(`📍 ${mapsUrl(pickupCoords)}`);
      }
      lines.push(`${o.address}: ${address.trim()}`);
      if (deliveryCoords) lines.push(`📍 ${mapsUrl(deliveryCoords)}`);
    }

    if (pickupDate) lines.push(`${o.pickupDate}: ${pickupDate}`);
    if (note.trim()) lines.push(`${o.notes}: ${note.trim()}`);

    return lines.join("\n");
  }

  function sendWhatsApp() {
    if (!validate()) return;
    if (!whatsapp) {
      toast.error(o.whatsappUnavailable);
      return;
    }

    let digits = whatsapp.replace(/\D/g, "");
    if (digits.startsWith("0")) digits = `212${digits.slice(1)}`;
    const url = `https://wa.me/${digits}?text=${encodeURIComponent(
      buildWhatsAppMessage()
    )}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function resetForm() {
    setSuccess(null);
    setQuantities({});
    setNote("");
    setPickupDate("");
    setPickupAddress("");
    setAddress("");
    setPickupCoords(null);
    setDeliveryCoords(null);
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
            <Button type="button" onClick={resetForm}>
              {o.newOrder}
            </Button>
            <Button asChild variant="outline">
              <Link href={`/store/${slug}`}>
                {dict.store.public.backHome}
              </Link>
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
        {/* <Card>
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
                    "flex items-center justify-between gap-3 rounded-2xl border p-3 transition-colors",
                    quantity > 0 ? "border-primary/40 bg-primary/5" : ""
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {service.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={service.imageUrl}
                        alt={service.name}
                        className="h-20 w-24 shrink-0 rounded-xl border object-cover"
                      />
                    ) : (
                      <span className="bg-primary/10 text-primary grid h-20 w-24 shrink-0 place-items-center rounded-xl">
                        <Sparkles className="size-6" />
                      </span>
                    )}
                    <div className="grid min-w-0 gap-0.5">
                      <span className="truncate text-sm font-medium">
                        {service.name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {formatMoney(dict, service.price)} ·{" "}
                        {dict.store.public.perItem}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {quantity > 0 ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-10"
                          aria-label={`- ${service.name}`}
                          onClick={() => setQuantity(service.id, quantity - 1)}
                        >
                          {quantity === 1 ? (
                            <Trash2 className="size-5" />
                          ) : (
                            <Minus className="size-5" />
                          )}
                        </Button>
                        <span className="w-9 text-center text-base font-semibold tabular-nums">
                          {quantity}
                        </span>
                      </>
                    ) : null}
                    <Button
                      type="button"
                      variant={quantity > 0 ? "outline" : "default"}
                      size="icon"
                      className="size-10"
                      aria-label={`+ ${service.name}`}
                      onClick={() => setQuantity(service.id, quantity + 1)}
                    >
                      <Plus className="size-5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card> */}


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
                  "relative flex items-start gap-3 rounded-2xl border p-5 text-start transition-colors",
                  fulfillment === "pickup"
                    ? "border-primary bg-primary/5 ring-primary/20 ring-2"
                    : "text-muted-foreground hover:bg-muted/50"
                )}
              >
                <span
                  className={cn(
                    "grid size-12 shrink-0 place-items-center rounded-2xl",
                    fulfillment === "pickup"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  <Store className="size-6" />
                </span>
                <span className="grid gap-1.5 pe-6">
                  <span className="text-foreground text-base font-semibold">
                    {o.pickup}
                  </span>
                  <span className="text-muted-foreground text-sm leading-relaxed">
                    {o.pickupHint}
                  </span>
                </span>
                {fulfillment === "pickup" ? (
                  <CheckCircle2 className="text-primary absolute end-4 top-4 size-5" />
                ) : null}
              </button>
              {offersDelivery ? (
                <button
                  type="button"
                  onClick={() => setFulfillment("delivery")}
                  className={cn(
                    "relative flex items-start gap-3 rounded-2xl border p-5 text-start transition-colors",
                    fulfillment === "delivery"
                      ? "border-primary bg-primary/5 ring-primary/20 ring-2"
                      : "text-muted-foreground hover:bg-muted/50"
                  )}
                >
                  <span
                    className={cn(
                      "grid size-12 shrink-0 place-items-center rounded-2xl",
                      fulfillment === "delivery"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    <Truck className="size-6" />
                  </span>
                  <span className="grid gap-1.5 pe-6">
                    <span className="text-foreground text-base font-semibold">
                      {o.delivery}
                    </span>
                    <span className="text-muted-foreground text-sm leading-relaxed">
                      {o.deliveryHint}
                    </span>
                  </span>
                  {fulfillment === "delivery" ? (
                    <CheckCircle2 className="text-primary absolute end-4 top-4 size-5" />
                  ) : null}
                </button>
              ) : null}
            </div>

            {fulfillment === "pickup" && storeAddress ? (
              <div className="bg-muted/40 flex items-start justify-between gap-3 rounded-xl p-3 text-sm">
                <span className="flex items-start gap-2">
                  <MapPin className="text-primary mt-0.5 size-4 shrink-0" />
                  <span>{storeAddress}</span>
                </span>
                {storeMapUrl ? (
                  <a
                    href={storeMapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary inline-flex shrink-0 items-center gap-1 text-xs font-medium hover:underline"
                  >
                    {o.viewOnMap}
                    <ExternalLink className="size-3" />
                  </a>
                ) : null}
              </div>
            ) : null}

            {fulfillment === "delivery" ? (
              <div className="grid gap-5 rounded-xl border p-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="online-pickup-address">
                    {o.pickupAddress}
                  </Label>
                  <Textarea
                    id="online-pickup-address"
                    value={pickupAddress}
                    onChange={(event) => setPickupAddress(event.target.value)}
                    placeholder={o.pickupAddressPlaceholder}
                    rows={2}
                    maxLength={500}
                  />
                  <p className="text-muted-foreground text-xs">
                    {o.pickupAddressHint}
                  </p>
                  <LocationRow
                    dict={dict}
                    locating={locating}
                    target="pickup"
                    coords={pickupCoords}
                    onLocate={() => locate("pickup")}
                  />
                </div>

                <div className="grid gap-1.5 border-t pt-4">
                  <Label htmlFor="online-address">{o.address}</Label>
                  <Textarea
                    id="online-address"
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    placeholder={o.addressPlaceholder}
                    rows={2}
                    maxLength={500}
                  />
                  <LocationRow
                    dict={dict}
                    locating={locating}
                    target="delivery"
                    coords={deliveryCoords}
                    onLocate={() => locate("delivery")}
                  />
                </div>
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

            {whatsapp ? (
              <div className="grid gap-1.5">
                <Button
                  type="button"
                  onClick={sendWhatsApp}
                  disabled={pending}
                  size="lg"
                  className="w-full bg-[#25D366] text-white shadow-sm hover:bg-[#1ebe5b]"
                >
                  <MessageCircle className="size-5" />
                  {o.whatsappBig}
                </Button>
                <p className="text-muted-foreground text-center text-xs">
                  {o.whatsappBigHint}
                </p>
              </div>
            ) : null}

            {whatsapp ? (
              <div className="flex items-center gap-3">
                <span className="bg-border h-px flex-1" />
                <span className="text-muted-foreground text-xs">
                  {o.orLabel}
                </span>
                <span className="bg-border h-px flex-1" />
              </div>
            ) : null}

            <Button
              type="button"
              onClick={submit}
              disabled={pending}
              size="lg"
              variant={whatsapp ? "outline" : "default"}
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

function LocationRow({
  dict,
  locating,
  target,
  coords,
  onLocate,
}: {
  dict: Dict;
  locating: LocationTarget | null;
  target: LocationTarget;
  coords: Coords | null;
  onLocate: () => void;
}) {
  const o = dict.store.public.order;
  const busy = locating === target;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onLocate}
        disabled={locating !== null}
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <LocateFixed className="size-4" />
        )}
        {busy ? o.locating : o.useMyLocation}
      </Button>

      {coords ? (
        <>
          <Badge variant="success" className="gap-1">
            <MapPin className="size-3" />
            {o.locationCaptured}
          </Badge>
          <a
            href={mapsUrl(coords)}
            target="_blank"
            rel="noreferrer"
            className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
          >
            {o.viewOnMap}
            <ExternalLink className="size-3" />
          </a>
        </>
      ) : null}
    </div>
  );
}
