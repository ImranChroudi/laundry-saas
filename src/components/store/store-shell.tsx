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
  active: "home" | "order";
  children: React.ReactNode;
}) {
  const p = dict.store.public;
  const base = `/store/${store.slug}`;
  const waNumber = whatsappNumber(store.whatsapp || store.phone);

  const links: { href: string; label: string; key: typeof active }[] = [
    { href: base, label: p.home, key: "home" },
    { href: `${base}/order`, label: p.orderOnline, key: "order" },
  ];

  return (
    <div className="bg-muted/20 flex min-h-dvh flex-col">
      <div className="sticky top-3 z-50 px-3 sm:px-6">
        <header className="border-border/70 bg-background/85 mx-auto w-full max-w-6xl rounded-2xl border shadow-[0_18px_50px_-35px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-3 px-3 sm:h-16 sm:px-4">
            <Link href={base} className="flex min-w-0 items-center gap-2.5">
              {store.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={store.logoUrl}
                  alt=""
                  className="border-border size-9 shrink-0 rounded-xl border object-cover sm:size-10"
                />
              ) : (
                <span className="bg-primary text-primary-foreground grid size-9 shrink-0 place-items-center rounded-xl sm:size-10">
                  <StoreIcon className="size-4" />
                </span>
              )}
              <span className="font-heading truncate text-base font-black tracking-tight">
                {store.name}
              </span>
            </Link>

            <nav className="text-muted-foreground hidden items-center gap-1 text-sm font-semibold sm:flex">
              {links.map((link) => (
                <Link
                  key={link.key}
                  href={link.href}
                  aria-current={active === link.key ? "page" : undefined}
                  className={
                    active === link.key
                      ? "bg-foreground text-background rounded-full px-4 py-1.5"
                      : "hover:text-foreground rounded-full px-4 py-1.5 transition-colors"
                  }
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <div className="flex items-center gap-1">
              <LanguageSwitcher lang={lang} dict={dict} />
              <Button
                asChild
                size="sm"
                className="hidden rounded-full px-4 sm:inline-flex"
              >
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
                    ? "bg-foreground text-background rounded-full px-3 py-1 text-xs font-semibold"
                    : "text-muted-foreground rounded-full px-3 py-1 text-xs font-semibold"
                }
              >
                {link.label}
              </Link>
            ))}
            <a
              href={waNumber ? `https://wa.me/${waNumber}` : `${base}/order`}
              target="_blank"
              rel="noreferrer"
              className="ms-auto rounded-full bg-[#25D366] px-3 py-1 text-xs font-semibold text-white"
            >
              {p.whatsapp}
            </a>
          </div>
        </header>
      </div>

      <main className="flex-1">{children}</main>

      {waNumber ? (
        <a
          href={`https://wa.me/${waNumber}?text=${encodeURIComponent(
            `${p.whatsappOrder} — ${store.name}`
          )}`}
          target="_blank"
          rel="noreferrer"
          className="fixed end-4 bottom-4 z-50 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-black/20 ring-4 ring-[#25D366]/20 transition-transform hover:scale-[1.03] sm:end-6 sm:bottom-6"
          aria-label={p.whatsappOrder}
        >
          <MessageCircle className="size-5" />
          <span className="hidden sm:inline">{p.whatsapp}</span>
        </a>
      ) : null}

      <footer className="bg-foreground text-background mt-10">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] sm:px-6">
          <div className="grid content-start gap-3">
            <div className="flex items-center gap-3">
              {store.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={store.logoUrl}
                  alt=""
                  className="size-11 rounded-xl border border-white/20 object-cover"
                />
              ) : (
                <span className="bg-background text-foreground grid size-11 place-items-center rounded-xl">
                  <StoreIcon className="size-5" />
                </span>
              )}
              <p className="font-heading text-2xl font-black tracking-tight">
                {store.name}
              </p>
            </div>
            {store.tagline ? (
              <p className="text-background/70 max-w-md text-sm">
                {store.tagline}
              </p>
            ) : null}
            <div className="text-background/70 mt-2 grid gap-2 text-sm">
              {store.address || store.city ? (
                <span className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {[store.address, store.city].filter(Boolean).join(", ")}
                  </span>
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
                  className="hover:text-background flex w-fit items-center gap-2 transition-colors"
                >
                  <Phone className="size-4 shrink-0" />
                  <span>{store.phone}</span>
                </a>
              ) : null}
            </div>
          </div>

          <div className="grid content-start gap-3 sm:justify-self-end">
            <p className="text-background/60 text-[11px] font-semibold tracking-[0.3em] uppercase">
              {p.orderOnline}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                asChild
                size="sm"
                className="bg-background text-foreground hover:bg-background/90 rounded-full"
              >
                <Link href={`${base}/order`}>{p.orderOnline}</Link>
              </Button>
              {store.whatsapp || store.phone ? (
                <Button
                  asChild
                  size="sm"
                  className="rounded-full bg-[#25D366] text-white hover:bg-[#1ebe5b]"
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
        <div className="border-background/10 text-background/50 border-t py-4 text-center text-xs">
          {p.footer.replace("{brand}", dict.brand)}
        </div>
      </footer>
    </div>
  );
}
