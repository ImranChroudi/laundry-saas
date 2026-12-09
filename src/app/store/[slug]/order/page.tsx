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
    <StoreShell dict={dict} lang={lang} store={store} active="order">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-6 grid gap-1">
          <h1 className="font-heading text-2xl font-bold">{p.order.title}</h1>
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
          />
        )}
      </div>
    </StoreShell>
  );
}
