import Link from "next/link";
import {
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  Store as StoreIcon,
} from "lucide-react";

import { LanguageSwitcher } from "@/components/auth/language-switcher";
import { Button } from "@/components/ui/button";
import type { Dict, SupportedLang } from "@/lib/i18n/dictionaries";
import { whatsappNumber } from "@/lib/maps";
import type { PublicStore } from "@/lib/store";

function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

function whatsappHref(phone: string) {
  return `https://wa.me/${whatsappNumber(phone)}`;
}

export function StoreShell({
  dict,
  lang,
  store,
  active,
  children,
}: {
  dict: Dict;
  lang: SupportedLang;
  store: PublicStore;
  active: "home" | "order" | "track";
  children: React.ReactNode;
}) {
  const p = dict.store.public;
  const base = `/store/${store.slug}`;
  const waNumber = whatsappNumber(store.whatsapp || store.phone);

  const links: { href: string; label: string; key: typeof active }[] = [
    { href: base, label: p.home, key: "home" },
    { href: `${base}/order`, label: p.orderOnline, key: "order" },
    { href: `${base}/track`, label: p.trackOrder, key: "track" },
  ];

  return (
    <div className="bg-muted/20 flex min-h-dvh flex-col">
      <header className="border-border/60 bg-background/85 sticky top-0 z-50 border-b backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href={base} className="flex min-w-0 items-center gap-2.5">
            {store.logoUrl ? (
              <img
                src={store.logoUrl}
                alt=""
                className="border-border size-9 shrink-0 rounded-xl border object-cover"
              />
            ) : (
              <span className="bg-primary text-primary-foreground grid size-9 shrink-0 place-items-center rounded-xl">
                <StoreIcon className="size-4" />
              </span>
            )}
            <span className="font-heading truncate text-base font-bold">
              {store.name}
            </span>
          </Link>

          <nav className="text-muted-foreground hidden items-center gap-5 text-sm font-medium sm:flex">
            {links.map((link) => (
              <Link
                key={link.key}
                href={link.href}
                aria-current={active === link.key ? "page" : undefined}
                className={
                  active === link.key
                    ? "text-foreground"
                    : "hover:text-foreground transition-colors"
                }
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1">
            <LanguageSwitcher lang={lang} dict={dict} />
            <Button asChild size="sm" className="hidden sm:inline-flex">
              <Link href={`${base}/order`}>{p.orderOnline}</Link>
            </Button>
          </div>
        </div>

        <div className="border-border/60 flex gap-1 overflow-x-auto border-t px-3 py-1.5 sm:hidden">
          {links.map((link) => (
            <Link
              key={link.key}
              href={link.href}
              className={
                active === link.key
                  ? "bg-primary/10 text-primary rounded-lg px-2.5 py-1 text-xs font-medium"
                  : "text-muted-foreground rounded-lg px-2.5 py-1 text-xs font-medium"
              }
            >
              {link.label}
            </Link>
          ))}
        </div>
      </header>

      <main className="flex-1">{children}</main>

      {waNumber ? (
        <a
          href={`https://wa.me/${waNumber}?text=${encodeURIComponent(
            `${p.whatsappOrder} — ${store.name}`
          )}`}
          target="_blank"
          rel="noreferrer"
          className="fixed end-4 bottom-4 z-50 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-black/20 transition-transform hover:scale-[1.03] sm:end-6 sm:bottom-6"
          aria-label={p.whatsappOrder}
        >
          <MessageCircle className="size-5" />
          <span className="hidden sm:inline">{p.whatsapp}</span>
        </a>
      ) : null}

      <footer className="border-border/60 bg-background border-t">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:grid-cols-3 sm:px-6">
          <div className="grid content-start gap-2">
            <p className="font-heading text-base font-bold">{store.name}</p>
            {store.tagline ? (
              <p className="text-muted-foreground text-sm">{store.tagline}</p>
            ) : null}
          </div>
          <div className="text-muted-foreground grid content-start gap-2 text-sm">
            {store.address || store.city ? (
              <span className="flex items-start gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0" />
                <span>{[store.address, store.city].filter(Boolean).join(", ")}</span>
              </span>
            ) : null}
            {store.openingHours ? (
              <span className="flex items-start gap-2">
                <Clock className="mt-0.5 size-4 shrink-0" />
                <span>{store.openingHours}</span>
              </span>
            ) : null}
            {store.phone ? (
              <a
                href={telHref(store.phone)}
                dir="ltr"
                className="flex items-center gap-2 hover:text-foreground"
              >
                <Phone className="size-4 shrink-0" />
                <span>{store.phone}</span>
              </a>
            ) : null}
          </div>
          <div className="grid content-start gap-2 sm:justify-self-end">
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href={`${base}/order`}>{p.orderOnline}</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`${base}/track`}>{p.trackOrder}</Link>
              </Button>
              {store.whatsapp || store.phone ? (
                <Button
                  asChild
                  size="sm"
                  className="bg-[#25D366] text-white hover:bg-[#1ebe5b]"
                >
                  <a
                    href={whatsappHref(store.whatsapp || store.phone!)}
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
        </div>
        <div className="border-border/60 text-muted-foreground border-t py-3 text-center text-xs">
          {p.footer.replace("{brand}", dict.brand)}
        </div>
      </footer>
    </div>
  );
}
