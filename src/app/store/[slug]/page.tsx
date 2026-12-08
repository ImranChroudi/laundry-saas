import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  Sparkles,
  Store as StoreIcon,
} from "lucide-react";

import { StoreShell } from "@/components/store/store-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/format";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";
import { loadPublishedStore, loadStoreServices } from "@/lib/store";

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

  const services = store.branchId
    ? await loadStoreServices(store.branchId)
    : [];
  const p = dict.store.public;

  return (
    <StoreShell dict={dict} lang={lang} store={store} active="home">
      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        {store.coverUrl ? (
          <img
            src={store.coverUrl}
            alt=""
            className="absolute inset-0 -z-20 size-full object-cover"
          />
        ) : (
          <div className="from-primary via-primary/90 to-info/80 absolute inset-0 -z-20 bg-gradient-to-br" />
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/45 to-black/10" />

        <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-5 px-4 py-16 sm:px-6 sm:py-24">
          <div className="flex items-center gap-3">
            {store.logoUrl ? (
              <img
                src={store.logoUrl}
                alt=""
                className="size-16 rounded-2xl border border-white/30 object-cover shadow-lg"
              />
            ) : (
              <span className="grid size-16 place-items-center rounded-2xl bg-white/15 text-white ring-1 ring-white/25 backdrop-blur">
                <StoreIcon className="size-7" />
              </span>
            )}
            <div className="text-white">
              <h1 className="font-heading text-3xl font-bold sm:text-4xl">
                {store.name}
              </h1>
              {store.tagline ? (
                <p className="max-w-2xl text-sm text-white/85 sm:text-base">
                  {store.tagline}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-white/85">
            {store.city ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 ring-1 ring-white/20">
                <MapPin className="size-3.5" />
                {store.city}
              </span>
            ) : null}
            {store.openingHours ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 ring-1 ring-white/20">
                <Clock className="size-3.5" />
                {store.openingHours}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button asChild size="lg" className="bg-white text-primary hover:bg-white/90">
              <Link href={`/store/${store.slug}/order`}>{p.orderOnline}</Link>
            </Button>
            {store.whatsapp || store.phone ? (
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/40 bg-white/5 text-white hover:bg-white/15 hover:text-white"
              >
                <a
                  href={`https://wa.me/${(store.whatsapp || store.phone || "").replace(/\D/g, "").replace(/^0/, "212")}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle className="size-4" />
                  {p.whatsapp}
                </a>
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Services */}
      <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-heading flex items-center gap-2 text-2xl font-bold">
              <Sparkles className="text-primary size-5" />
              {p.services}
            </h2>
            <p className="text-muted-foreground max-w-2xl text-sm">
              {p.servicesHint}
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href={`/store/${store.slug}/order`}>{p.orderOnline}</Link>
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
              <Card
                key={service.id}
                className="shadow-card hover:shadow-card-hover transition-shadow"
              >
                <CardContent className="flex items-start justify-between gap-3 p-4">
                  <div className="grid gap-1">
                    <span className="font-medium">{service.name}</span>
                    <span className="text-muted-foreground text-xs">
                      {p.perItem}
                    </span>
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

      {/* About + contact */}
      <section className="mx-auto grid w-full max-w-6xl gap-5 px-4 pb-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {store.description ? (
          <Card>
            <CardContent className="grid gap-2 p-6">
              <h2 className="font-heading text-xl font-bold">{p.aboutTitle}</h2>
              <p className="text-muted-foreground whitespace-pre-line text-sm leading-relaxed">
                {store.description}
              </p>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardContent className="grid gap-3 p-6">
            <h2 className="font-heading text-lg font-bold">{p.contact}</h2>
            {store.address || store.city ? (
              <p className="flex items-start gap-2 text-sm">
                <MapPin className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                <span>
                  {[store.address, store.city].filter(Boolean).join(", ")}
                </span>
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
            <div className="mt-2 flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href={`/store/${store.slug}/order`}>{p.orderOnline}</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`/store/${store.slug}/track`}>{p.trackOrder}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>
    </StoreShell>
  );
}
