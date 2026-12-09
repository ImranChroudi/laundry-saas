import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Store as StoreIcon } from "lucide-react";

import { StoreShell } from "@/components/store/store-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";
import { loadPublishedStore, loadStoreServices } from "@/lib/store";

import { OnlineOrderForm } from "./online-order-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "طلب جديد — المتجر الإلكتروني",
};

export default async function StoreOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ fulfillment?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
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
  const initialFulfillment =
    query.fulfillment === "delivery" ? "delivery" : "pickup";

  return (
    <StoreShell dict={dict} lang={lang} store={store} active="order">
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 grid gap-2">
          <span className="text-primary flex items-center gap-2 text-[11px] font-semibold tracking-[0.3em] uppercase">
            <span className="bg-primary h-px w-8" />
            {p.orderOnline}
          </span>
          <h1 className="font-heading text-3xl font-black tracking-tight sm:text-4xl">
            {p.order.title}
          </h1>
          <p className="text-muted-foreground max-w-2xl text-sm">
            {p.order.description}
          </p>
        </div>

        {!store.branchId || services.length === 0 ? (
          <Card>
            <CardContent className="grid place-items-center gap-3 py-14 text-center">
              <span className="bg-muted grid size-12 place-items-center rounded-full">
                <StoreIcon className="text-muted-foreground size-6" />
              </span>
              <p className="text-muted-foreground text-sm">{p.noServices}</p>
              <Button asChild variant="outline">
                <Link href={`/store/${store.slug}`}>{p.backHome}</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <OnlineOrderForm
            dict={dict}
            slug={store.slug}
            storeName={store.name}
            storeAddress={
              [store.branchAddress || store.address, store.city]
                .filter(Boolean)
                .join(", ")
            }
            storeMapUrl={store.branchMapUrl}
            whatsapp={store.whatsapp || store.phone}
            services={services}
            offersDelivery={store.offersDelivery}
            deliveryFee={store.deliveryFee}
            minOrder={store.minOrder}
            initialFulfillment={initialFulfillment}
          />
        )}
      </div>
    </StoreShell>
  );
}
