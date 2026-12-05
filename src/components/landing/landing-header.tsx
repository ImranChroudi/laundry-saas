import Link from "next/link";

import { LanguageSwitcher } from "@/components/auth/language-switcher";
import { Button } from "@/components/ui/button";
import type { Dict, SupportedLang } from "@/lib/i18n/dictionaries";

/**
 * Public marketing header: anchors stay server-rendered, only the language
 * switcher needs the client.
 */
export function LandingHeader({
  dict,
  lang,
}: {
  dict: Dict;
  lang: SupportedLang;
}) {
  const nav = dict.landing.nav;

  return (
    <header className="border-border/60 bg-background/80 sticky top-0 z-50 border-b backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-heading text-base font-bold sm:text-lg"
        >
          <img
            src="/logo.png"
            alt=""
            className="size-9 rounded-xl shadow-sm ring-1 ring-black/5"
          />
          <span>{dict.brand}</span>
        </Link>

        <nav className="text-muted-foreground hidden items-center gap-6 text-sm font-medium lg:flex">
          <a className="hover:text-foreground transition-colors" href="#features">
            {nav.features}
          </a>
          <a className="hover:text-foreground transition-colors" href="#how">
            {nav.how}
          </a>
          <a className="hover:text-foreground transition-colors" href="#pricing">
            {nav.pricing}
          </a>
          <a className="hover:text-foreground transition-colors" href="#faq">
            {nav.faq}
          </a>
        </nav>

        <div className="flex items-center gap-1">
          <LanguageSwitcher lang={lang} dict={dict} />
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/login">{nav.login}</Link>
          </Button>
          <Button asChild size="sm" className="h-9 px-3.5 text-sm">
            <Link href="/onboarding">{nav.cta}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
