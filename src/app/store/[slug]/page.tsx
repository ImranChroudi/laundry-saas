import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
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
  const orderHref = `/store/${store.slug}/order`;

  function productInquiry(name: string, price: number) {
    const message = `${p.whatsappOrder} — ${storeName}\n${name} — ${formatMoney(
      dict,
      price
    )}`;
    return `https://wa.me/${wa}?text=${encodeURIComponent(message)}`;
  }

  return (
    <StoreShell dict={dict} lang={lang} store={store} active="home">
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 sm:pt-10">
        <div className="bg-card relative grid overflow-hidden rounded-[2rem] border shadow-[0_30px_80px_-50px_rgba(0,0,0,0.45)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div className="relative z-10 grid content-center gap-6 p-7 sm:p-10 lg:p-14">
            <div className="flex flex-wrap items-center gap-2">
              {store.city ? (
                <span className="bg-muted/70 text-foreground inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
                  <MapPin className="size-3.5" />
                  {store.city}
                </span>
              ) : null}
              {store.openingHours ? (
                <span className="bg-muted/70 text-foreground inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
                  <Clock className="size-3.5" />
                  {store.openingHours}
                </span>
              ) : null}
              <span className="bg-success/15 text-success inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
                <BadgeCheck className="size-3.5" />
                {p.available}
              </span>
            </div>

            <div className="grid gap-4">
              <p className="text-primary text-[11px] font-semibold tracking-[0.35em] uppercase">
                {p.services}
              </p>
              <h1 className="font-heading max-w-xl text-4xl leading-[1.05] font-black tracking-tight sm:text-5xl lg:text-6xl">
                {store.name}
              </h1>
              {store.tagline ? (
                <p className="text-foreground/80 max-w-lg text-base font-medium sm:text-lg">
                  {store.tagline}
                </p>
              ) : null}
              {store.description ? (
                <p className="text-muted-foreground max-w-lg text-sm leading-relaxed">
                  {store.description}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button asChild size="lg" className="rounded-full px-6">
                <Link href={orderHref}>
                  <ShoppingBag className="size-4" />
                  {p.orderOnline}
                </Link>
              </Button>
              {wa ? (
                <Button
                  asChild
                  size="lg"
                  className="rounded-full bg-[#25D366] px-6 text-white shadow-lg shadow-[#25D366]/25 hover:bg-[#1ebe5b]"
                >
                  <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                    <MessageCircle className="size-4" />
                    {p.whatsappOrder}
                  </a>
                </Button>
              ) : null}
            </div>
          </div>

          <div className="relative min-h-72 overflow-hidden sm:min-h-96 lg:min-h-[34rem]">
            {store.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={store.coverUrl}
                alt=""
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <div className="from-primary via-primary/80 to-info grid size-full place-items-center bg-gradient-to-br p-8">
                <div className="grid place-items-center gap-3 text-center text-white">
                  <Sparkles className="size-10" />
                  <p className="font-heading text-2xl font-bold">{store.name}</p>
                  <p className="max-w-xs text-sm text-white/80">
                    {store.tagline ?? p.servicesHint}
                  </p>
                </div>
              </div>
            )}

            {store.logoUrl ? (
              <div className="bg-background/90 absolute start-5 bottom-5 flex items-center gap-3 rounded-2xl border p-2.5 pe-4 shadow-xl backdrop-blur-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={store.logoUrl}
                  alt=""
                  className="border-border size-11 rounded-xl border object-cover"
                />
                <span className="font-heading text-sm font-bold">
                  {store.name}
                </span>
              </div>
            ) : null}

            <div className="bg-background/85 absolute end-5 top-5 -rotate-2 rounded-full border px-3.5 py-1.5 text-[11px] font-bold tracking-wide shadow-sm backdrop-blur">
              {p.perItem} · {p.services}
            </div>
          </div>
        </div>
      </section>

      {/* ── Services ─────────────────────────────────────────────────────── */}
      <section
        id="services"
        className="mx-auto w-full max-w-6xl px-4 pt-14 pb-6 sm:px-6 sm:pt-20"
      >
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-2">
            <span className="text-primary flex items-center gap-2 text-[11px] font-semibold tracking-[0.3em] uppercase">
              <span className="bg-primary h-px w-8" />
              01 — {p.services}
            </span>
            <h2 className="font-heading max-w-xl text-3xl font-black tracking-tight sm:text-4xl">
              {p.services}
            </h2>
            <p className="text-muted-foreground max-w-xl text-sm">
              {p.servicesHint}
            </p>
          </div>
          <Link
            href={orderHref}
            className="text-primary group inline-flex items-center gap-2 text-sm font-semibold"
          >
            {p.orderOnline}
            <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-full transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5">
              <ArrowRight className="size-4" />
            </span>
          </Link>
        </div>

        {services.length === 0 ? (
          <div className="text-muted-foreground rounded-3xl border border-dashed p-12 text-center text-sm">
            {p.noServices}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service, index) => (
              <article
                key={service.id}
                className="group bg-card relative flex flex-col overflow-hidden rounded-3xl border transition-shadow hover:shadow-xl"
              >
                <div className="relative h-60 overflow-hidden sm:h-64">
                  {service.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={service.imageUrl}
                      alt={service.name}
                      loading="lazy"
                      className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                    />
                  ) : (
                    <div className="from-primary/15 via-background to-info/15 grid size-full place-items-center bg-gradient-to-br">
                      <span className="font-heading text-primary/20 text-7xl font-black">
                        0{index + 1}
                      </span>
                    </div>
                  )}

                  <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/25 to-transparent" />

                  <span className="bg-background/90 absolute end-4 top-4 -rotate-2 rounded-xl border px-3 py-1.5 text-sm font-bold shadow-sm backdrop-blur">
                    {formatMoney(dict, service.price)}
                  </span>
                </div>

                <div className="grid flex-1 gap-3 p-5">
                  <div className="grid gap-1">
                    <span className="text-muted-foreground text-[10px] font-semibold tracking-[0.25em] uppercase">
                      {String(index + 1).padStart(2, "0")} · {p.perItem}
                    </span>
                    <h3 className="font-heading text-lg font-bold">
                      {service.name}
                    </h3>
                  </div>
                  <Link
                    href={orderHref}
                    className="bg-foreground text-background mt-auto inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition-colors hover:opacity-90"
                  >
                    {p.orderOnline}
                    <ArrowUpRight className="size-4" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* ── Pickup vs home collection ────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="mb-6 grid gap-2">
          <span className="text-primary flex items-center gap-2 text-[11px] font-semibold tracking-[0.3em] uppercase">
            <span className="bg-primary h-px w-8" />
            02 — {p.chooseTitle}
          </span>
          <h2 className="font-heading text-3xl font-black tracking-tight sm:text-4xl">
            {p.chooseTitle}
          </h2>
          <p className="text-muted-foreground max-w-xl text-sm">
            {p.chooseHint}
          </p>
        </div>

        <div
          className={`grid gap-4 ${store.offersDelivery ? "lg:grid-cols-2" : ""}`}
        >
          <div className="bg-primary text-primary-foreground relative min-h-72 overflow-hidden rounded-3xl p-7 sm:p-9">
            <StoreIcon className="text-primary-foreground/10 absolute -end-6 -bottom-8 size-56" />
            <div className="relative grid h-full content-between gap-8">
              <div className="grid gap-4">
                <span className="bg-primary-foreground/15 grid size-12 place-items-center rounded-2xl backdrop-blur">
                  <StoreIcon className="size-6" />
                </span>
                <div className="grid gap-2">
                  <h3 className="font-heading text-2xl font-bold">
                    {p.order.pickup}
                  </h3>
                  <p className="text-primary-foreground/80 max-w-md text-sm leading-relaxed">
                    {p.order.pickupHint}
                  </p>
                </div>
                {place ? (
                  <p className="text-primary-foreground/80 flex items-start gap-2 text-sm">
                    <MapPin className="mt-0.5 size-4 shrink-0" />
                    <span>{place}</span>
                  </p>
                ) : null}
              </div>
              <Button
                asChild
                size="lg"
                className="bg-background text-foreground hover:bg-background/90 w-fit rounded-full px-5"
              >
                <Link href={`${orderHref}?fulfillment=pickup`}>
                  {p.orderOnline}
                  <ArrowRight className="size-4 rtl:rotate-180" />
                </Link>
              </Button>
            </div>
          </div>

          {store.offersDelivery ? (
            <div className="bg-foreground text-background relative min-h-72 overflow-hidden rounded-3xl p-7 sm:p-9">
              <Truck className="text-background/10 absolute -end-6 -bottom-8 size-56" />
              <div className="relative grid h-full content-between gap-8">
                <div className="grid gap-4">
                  <span className="bg-background/15 grid size-12 place-items-center rounded-2xl backdrop-blur">
                    <Truck className="size-6" />
                  </span>
                  <div className="grid gap-2">
                    <h3 className="font-heading text-2xl font-bold">
                      {p.order.delivery}
                    </h3>
                    <p className="text-background/75 max-w-md text-sm leading-relaxed">
                      {p.order.deliveryHint}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {store.deliveryFee > 0 ? (
                      <span className="bg-background/10 rounded-full px-3 py-1 text-xs font-medium">
                        {p.order.deliveryFee}:{" "}
                        {formatMoney(dict, store.deliveryFee)}
                      </span>
                    ) : null}
                    {store.minOrder > 0 ? (
                      <span className="bg-background/10 rounded-full px-3 py-1 text-xs font-medium">
                        {p.order.minOrderHint.replace(
                          "{amount}",
                          formatMoney(dict, store.minOrder)
                        )}
                      </span>
                    ) : null}
                  </div>
                </div>
                <Button
                  asChild
                  size="lg"
                  className="w-fit rounded-full bg-[#25D366] px-5 text-white hover:bg-[#1ebe5b]"
                >
                  <Link href={`${orderHref}?fulfillment=delivery`}>
                    {p.orderOnline}
                    <ArrowRight className="size-4 rtl:rotate-180" />
                  </Link>
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* ── Products ─────────────────────────────────────────────────────── */}
      {products.length > 0 ? (
        <section className="bg-muted/40 border-y">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
            <div className="mb-7 grid gap-2">
              <span className="text-primary flex items-center gap-2 text-[11px] font-semibold tracking-[0.3em] uppercase">
                <span className="bg-primary h-px w-8" />
                03 — {p.products}
              </span>
              <h2 className="font-heading text-3xl font-black tracking-tight sm:text-4xl">
                {p.products}
              </h2>
              <p className="text-muted-foreground max-w-xl text-sm">
                {p.productsHint}
              </p>
            </div>

            {products.length === 1 ? (
              (() => {
                const product = products[0];
                const inStock = product.quantity > 0;
                return (
                  <article className="group bg-card relative grid overflow-hidden rounded-[2rem] border md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
                    <div className="relative h-72 overflow-hidden sm:h-96 md:h-auto md:min-h-[24rem]">
                      {product.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={product.photoUrl}
                          alt={product.name}
                          loading="lazy"
                          className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="from-info/15 via-background to-primary/15 grid size-full place-items-center bg-gradient-to-br">
                          <ShoppingBag className="text-info/30 size-16" />
                        </div>
                      )}
                      <Badge
                        variant={inStock ? "success" : "destructive"}
                        className="absolute start-4 top-4 shadow-sm"
                      >
                        {inStock ? p.available : p.outOfStock}
                      </Badge>
                    </div>
                    <div className="grid content-center gap-4 p-7 sm:p-10">
                      <span className="text-muted-foreground text-[10px] font-semibold tracking-[0.25em] uppercase">
                        01 · {p.products}
                      </span>
                      <h3 className="font-heading text-3xl font-black tracking-tight sm:text-4xl">
                        {product.name}
                      </h3>
                      <p className="text-2xl font-black">
                        {formatMoney(dict, product.price)}
                      </p>
                      {wa ? (
                        <Button
                          asChild
                          className="w-fit rounded-full bg-[#25D366] px-5 text-white hover:bg-[#1ebe5b]"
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
                    </div>
                  </article>
                );
              })()
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((product) => {
                  const inStock = product.quantity > 0;
                  return (
                    <article
                      key={product.id}
                      className="group bg-card relative overflow-hidden rounded-3xl border"
                    >
                      <div className="relative h-64 overflow-hidden sm:h-72">
                        {product.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={product.photoUrl}
                            alt={product.name}
                            loading="lazy"
                            className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                          />
                        ) : (
                          <div className="from-info/15 via-background to-primary/15 grid size-full place-items-center bg-gradient-to-br">
                            <ShoppingBag className="text-info/30 size-14" />
                          </div>
                        )}
                        <Badge
                          variant={inStock ? "success" : "destructive"}
                          className="absolute start-4 top-4 shadow-sm"
                        >
                          {inStock ? p.available : p.outOfStock}
                        </Badge>
                      </div>

                      <div className="grid gap-3 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-heading min-w-0 truncate text-lg font-bold">
                            {product.name}
                          </h3>
                          <span className="bg-muted shrink-0 rounded-lg px-2.5 py-1 text-sm font-bold">
                            {formatMoney(dict, product.price)}
                          </span>
                        </div>
                        {wa ? (
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="border-success/40 text-success hover:bg-success/10 hover:text-success w-full rounded-full"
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
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* ── Location + contact ───────────────────────────────────────────── */}
      <section className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="relative min-h-80 overflow-hidden rounded-3xl border lg:min-h-[28rem]">
          {coords ? (
            <iframe
              src={mapEmbedUrl(coords)}
              title={p.branchLocation}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="absolute inset-0 size-full border-0"
            />
          ) : (
            <div className="from-primary/10 via-background to-info/10 grid size-full min-h-80 place-items-center bg-gradient-to-br p-8 text-center lg:min-h-[28rem]">
              <div className="grid justify-items-center gap-2">
                <span className="bg-background text-primary grid size-16 place-items-center rounded-2xl shadow-sm">
                  <MapPin className="size-7" />
                </span>
                <p className="font-heading text-lg font-bold">{p.findUs}</p>
                {place ? (
                  <p className="text-muted-foreground text-sm">{place}</p>
                ) : null}
                {store.branchMapUrl ? (
                  <a
                    href={store.branchMapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary text-sm font-semibold hover:underline"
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

          {coords || store.branchMapUrl ? (
            <div className="bg-background/90 absolute start-4 bottom-4 flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-sm backdrop-blur">
              <MapPin className="text-primary size-3.5" />
              {store.branchName ?? p.branchLocation}
            </div>
          ) : null}
        </div>

        <div className="bg-card grid content-between gap-6 rounded-3xl border p-7 sm:p-9">
          <div className="grid gap-5">
            <div className="grid gap-1.5">
              <span className="text-primary text-[11px] font-semibold tracking-[0.3em] uppercase">
                04 — {p.contact}
              </span>
              <h2 className="font-heading text-2xl font-black tracking-tight">
                {p.findUs}
              </h2>
              <p className="text-muted-foreground text-sm">{p.findUsHint}</p>
            </div>

            <div className="grid gap-3 text-sm">
              {place ? (
                <p className="flex items-start gap-2.5">
                  <MapPin className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                  <span>{place}</span>
                </p>
              ) : null}
              {store.openingHours ? (
                <p className="flex items-start gap-2.5">
                  <Clock className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                  <span>{store.openingHours}</span>
                </p>
              ) : null}
              {store.phone ? (
                <a
                  href={`tel:${store.phone.replace(/[^\d+]/g, "")}`}
                  dir="ltr"
                  className="hover:text-primary flex items-center gap-2.5 transition-colors"
                >
                  <Phone className="text-muted-foreground size-4 shrink-0" />
                  <span>{store.phone}</span>
                </a>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" className="rounded-full">
              <Link href={orderHref}>{p.orderOnline}</Link>
            </Button>
            {wa ? (
              <Button
                asChild
                size="sm"
                className="rounded-full bg-[#25D366] text-white hover:bg-[#1ebe5b]"
              >
                <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                  <MessageCircle className="size-4" />
                  {p.whatsappOrder}
                </a>
              </Button>
            ) : null}
            {coords ? (
              <Button asChild size="sm" variant="outline" className="rounded-full">
                <a href={mapLink(coords)} target="_blank" rel="noreferrer">
                  <MapPin className="size-4" />
                  {p.viewMap}
                </a>
              </Button>
            ) : null}
          </div>
        </div>
      </section>
    </StoreShell>
  );
}
