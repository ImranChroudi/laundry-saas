import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { StoreShell } from "@/components/store/store-shell";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";
import { loadPublishedStore } from "@/lib/store";

import { TrackOrderForm } from "./track-order-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "تتبع الطلب — المتجر الإلكتروني",
};

export default async function StoreTrackPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ number?: string; phone?: string }>;
}) {
  const [{ slug }, query, dict, lang] = await Promise.all([
    params,
    searchParams,
    getDict(),
    getLang(),
  ]);
  const store = await loadPublishedStore(slug);
  if (!store) notFound();

  const p = dict.store.public;
  const initialNumber = Number(query.number);
  const initialPhone = query.phone ?? "";

  return (
    <StoreShell dict={dict} lang={lang} store={store} active="track">
      <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
        <div className="mb-6 grid gap-1">
          <h1 className="font-heading text-2xl font-bold">{p.track.title}</h1>
          <p className="text-muted-foreground text-sm">{p.track.description}</p>
        </div>

        <TrackOrderForm
          dict={dict}
          slug={store.slug}
          initialNumber={
            Number.isFinite(initialNumber) && initialNumber > 0
              ? String(initialNumber)
              : ""
          }
          initialPhone={initialPhone}
          storePhone={store.phone}
        />
      </div>
    </StoreShell>
  );
}
