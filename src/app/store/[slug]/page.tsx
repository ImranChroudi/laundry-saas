import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
  Sparkles,
  Store as StoreIcon,
  Truck,
} from "lucide-react";

import { StoreShell } from "@/components/store/store-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/format";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";
import { mapEmbedUrl, mapLink, whatsappNumber } from "@/lib/maps";
import {
  loadPublishedStore,
  loadStoreProducts,
  loadStoreServices,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const store = await loadPublishedStore(slug);
  if (!store) return { title: "—" };
  return {
    title: store.name,
    description: store.tagline ?? store.description ?? undefined,
  };
}

export default async function StorePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [store, dict, lang] = await Promise.all([
    loadPublishedStore(slug),
    getDict(),
    getLang(),
  ]);
  if (!store) notFound();

  const [services, products] = store.branchId
    ? await Promise.all([
        loadStoreServices(store.branchId),
        loadStoreProducts(store.branchId),
      ])
    : [[], []];

  const p = dict.store.public;
  const wa = whatsappNumber(store.whatsapp || store.phone);
  const coords =
    store.branchLatitude != null && store.branchLongitude != null
      ? { lat: store.branchLatitude, lng: store.branchLongitude }
      : null;
  const place = [store.branchAddress || store.address, store.city]
    .filter(Boolean)
    .join(", ");
  const storeName = store.name;

  function productInquiry(name: string, price: number) {
    const message = `${p.whatsappOrder} — ${storeName}\n${name} — ${formatMoney(
      dict,
      price
    )}`;
    return `https://wa.me/${wa}?text=${encodeURIComponent(message)}`;
  }

  return (
    <StoreShell dict={dict} lang={lang} store={store} active="home">
      {/* Hero */}
      <section className="mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
        <div className="grid overflow-hidden rounded-3xl border bg-card lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div className="grid content-center gap-5 p-6 sm:p-10">
            <div className="flex items-center gap-3">
              {store.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={store.logoUrl}
                  alt=""
                  className="border-border size-14 rounded-2xl border object-cover"
                />
              ) : (
                <span className="bg-primary text-primary-foreground grid size-14 place-items-center rounded-2xl">
                  <StoreIcon className="size-6" />
                </span>
              )}
              <div>
                <h1 className="font-heading text-2xl font-bold sm:text-3xl">
                  {store.name}
                </h1>
                {store.tagline ? (
                  <p className="text-muted-foreground text-sm">
                    {store.tagline}
                  </p>
                ) : null}
              </div>
            </div>

            {store.description ? (
              <p className="text-muted-foreground max-w-xl text-sm leading-relaxed">
                {store.description}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {store.city ? (
                <Badge variant="secondary" className="gap-1.5">
                  <MapPin className="size-3.5" />
                  {store.city}
                </Badge>
              ) : null}
              {store.openingHours ? (
                <Badge variant="secondary" className="gap-1.5">
                  <Clock className="size-3.5" />
                  {store.openingHours}
                </Badge>
              ) : null}
              <Badge variant="success" className="gap-1.5">
                <BadgeCheck className="size-3.5" />
                {p.available}
              </Badge>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button asChild size="lg">
                <Link href={`/store/${store.slug}/order`}>
                  <ShoppingBag className="size-4" />
                  {p.orderOnline}
                </Link>
              </Button>
              {wa ? (
                <Button
                  asChild
                  size="lg"
                  className="bg-[#25D366] text-white hover:bg-[#1ebe5b]"
                >
                  <a
                    href={`https://wa.me/${wa}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MessageCircle className="size-4" />
                    {p.whatsappOrder}
                  </a>
                </Button>
              ) : null}
            </div>
          </div>

          <div className="relative min-h-64 overflow-hidden">
            {store.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={store.coverUrl}
                alt=""
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <div className="from-primary via-primary/85 to-info grid size-full min-h-64 place-items-center bg-gradient-to-br p-8">
                <div className="grid place-items-center gap-3 text-center text-white">
                  <Sparkles className="size-10" />
                  <p className="font-heading text-xl font-bold">{store.name}</p>
                  <p className="max-w-xs text-sm text-white/80">
                    {store.tagline ?? p.servicesHint}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Services */}
      <section
        id="services"
        className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6"
      >
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-heading flex items-center gap-2 text-xl font-bold sm:text-2xl">
              <Sparkles className="text-primary size-5" />
              {p.services}
            </h2>
            <p className="text-muted-foreground max-w-2xl text-sm">
              {p.servicesHint}
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={`/store/${store.slug}/order`}>
              {p.orderOnline}
              <ArrowRight className="size-4 rtl:rotate-180" />
            </Link>
          </Button>
        </div>

        {services.length === 0 ? (
          <Card>
            <CardContent className="text-muted-foreground p-8 text-center text-sm">
              {p.noServices}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <Card key={service.id} className="overflow-hidden">
                {service.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={service.imageUrl}
                    alt={service.name}
                    className="h-36 w-full object-cover"
                  />
                ) : (
                  <div className="from-primary/10 to-info/10 grid h-36 place-items-center bg-gradient-to-br">
                    <span className="bg-background/70 text-primary grid size-14 place-items-center rounded-2xl shadow-sm">
                      <Sparkles className="size-6" />
                    </span>
                  </div>
                )}
                <CardContent className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{service.name}</p>
                    <p className="text-muted-foreground text-xs">
                      {p.perItem}
                    </p>
                  </div>
                  <Badge variant="info" className="shrink-0 text-sm">
                    {formatMoney(dict, service.price)}
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Pickup vs home collection */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-4 sm:px-6">
        <div className="bg-card rounded-3xl border p-6 sm:p-8">
          <div className="mb-5">
            <h2 className="font-heading text-xl font-bold sm:text-2xl">
              {p.chooseTitle}
            </h2>
            <p className="text-muted-foreground text-sm">{p.chooseHint}</p>
          </div>

          <div
            className={`grid gap-3 ${store.offersDelivery ? "sm:grid-cols-2" : ""}`}
          >
            <div className="bg-muted/20 grid content-start gap-3 rounded-2xl border p-5">
              <span className="bg-primary text-primary-foreground grid size-11 place-items-center rounded-xl">
                <StoreIcon className="size-5" />
              </span>
              <p className="font-semibold">{p.order.pickup}</p>
              <p className="text-muted-foreground text-sm leading-relaxed">
                {p.order.pickupHint}
              </p>
              {place ? (
                <p className="text-muted-foreground flex items-start gap-2 text-sm">
                  <MapPin className="mt-0.5 size-4 shrink-0" />
                  <span>{place}</span>
                </p>
              ) : null}
              <Button asChild size="sm" className="mt-1 w-full">
                <Link href={`/store/${store.slug}/order`}>
                  {p.orderOnline}
                  <ArrowRight className="size-4 rtl:rotate-180" />
                </Link>
              </Button>
            </div>

            {store.offersDelivery ? (
              <div className="bg-muted/20 grid content-start gap-3 rounded-2xl border p-5">
                <span className="bg-info text-info-foreground grid size-11 place-items-center rounded-xl">
                  <Truck className="size-5" />
                </span>
                <p className="font-semibold">{p.order.delivery}</p>
                <p className="text-muted-foreground text-sm leading-relaxed">
                  {p.order.deliveryHint}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {store.deliveryFee > 0 ? (
                    <Badge variant="secondary">
                      {p.order.deliveryFee}:{" "}
                      {formatMoney(dict, store.deliveryFee)}
                    </Badge>
                  ) : null}
                  {store.minOrder > 0 ? (
                    <Badge variant="secondary">
                      {p.order.minOrderHint.replace(
                        "{amount}",
                        formatMoney(dict, store.minOrder)
                      )}
                    </Badge>
                  ) : null}
                </div>
                <Button asChild size="sm" className="mt-1 w-full">
                  <Link href={`/store/${store.slug}/order`}>
                    {p.orderOnline}
                    <ArrowRight className="size-4 rtl:rotate-180" />
                  </Link>
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Products */}
      {products.length > 0 ? (
        <section className="bg-muted/30 border-y">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <div className="mb-5">
              <h2 className="font-heading flex items-center gap-2 text-xl font-bold sm:text-2xl">
                <ShoppingBag className="text-primary size-5" />
                {p.products}
              </h2>
              <p className="text-muted-foreground max-w-2xl text-sm">
                {p.productsHint}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => {
                const inStock = product.quantity > 0;
                return (
                  <Card key={product.id} className="overflow-hidden">
                    {product.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.photoUrl}
                        alt={product.name}
                        className="h-40 w-full object-cover"
                      />
                    ) : (
                      <div className="from-info/10 to-primary/10 grid h-40 place-items-center bg-gradient-to-br">
                        <span className="bg-background/70 text-info grid size-14 place-items-center rounded-2xl shadow-sm">
                          <ShoppingBag className="size-6" />
                        </span>
                      </div>
                    )}
                    <CardContent className="grid gap-3 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">
                            {product.name}
                          </p>
                          <Badge
                            variant={inStock ? "success" : "destructive"}
                            className="mt-1"
                          >
                            {inStock ? p.available : p.outOfStock}
                          </Badge>
                        </div>
                        <span className="shrink-0 text-sm font-bold">
                          {formatMoney(dict, product.price)}
                        </span>
                      </div>
                      {wa ? (
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="border-success/40 text-success hover:bg-success/10 hover:text-success w-full"
                        >
                          <a
                            href={productInquiry(product.name, product.price)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <MessageCircle className="size-4" />
                            {p.productOrder}
                          </a>
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      {/* Location + contact */}
      <section className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            {coords ? (
              <iframe
                src={mapEmbedUrl(coords)}
                title={p.branchLocation}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="h-80 w-full border-0"
              />
            ) : (
              <div className="from-primary/10 via-background to-info/10 grid h-64 place-items-center bg-gradient-to-br p-8 text-center sm:h-80">
                <div className="grid justify-items-center gap-2">
                  <span className="bg-background text-primary mx-auto grid size-14 place-items-center rounded-2xl shadow-sm">
                    <MapPin className="size-6" />
                  </span>
                  <p className="font-medium">{p.findUs}</p>
                  {place ? (
                    <p className="text-muted-foreground text-sm">{place}</p>
                  ) : null}
                  {store.branchMapUrl ? (
                    <a
                      href={store.branchMapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary text-sm font-medium hover:underline"
                    >
                      {p.viewMap}
                    </a>
                  ) : (
                    <p className="text-muted-foreground text-xs">
                      {p.mapUnavailable}
                    </p>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="grid content-start gap-4 p-6">
            <div>
              <h2 className="font-heading text-lg font-bold">{p.contact}</h2>
              <p className="text-muted-foreground text-sm">{p.findUsHint}</p>
            </div>

            {place ? (
              <p className="flex items-start gap-2 text-sm">
                <MapPin className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                <span>{place}</span>
              </p>
            ) : null}
            {store.openingHours ? (
              <p className="flex items-start gap-2 text-sm">
                <Clock className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                <span>{store.openingHours}</span>
              </p>
            ) : null}
            {store.phone ? (
              <a
                href={`tel:${store.phone.replace(/[^\d+]/g, "")}`}
                dir="ltr"
                className="hover:text-primary flex items-center gap-2 text-sm transition-colors"
              >
                <Phone className="text-muted-foreground size-4 shrink-0" />
                <span>{store.phone}</span>
              </a>
            ) : null}

            <div className="flex flex-wrap gap-2 pt-1">
              <Button asChild size="sm">
                <Link href={`/store/${store.slug}/order`}>{p.orderOnline}</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`/store/${store.slug}/track`}>
                  {p.trackOrder}
                </Link>
              </Button>
              {wa && coords ? (
                <Button asChild size="sm" variant="ghost">
                  <a href={mapLink(coords)} target="_blank" rel="noreferrer">
                    <MapPin className="size-4" />
                    {p.viewMap}
                  </a>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </section>
    </StoreShell>
  );
}
