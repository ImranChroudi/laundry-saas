import Link from "next/link";

import type { Dict } from "@/lib/i18n/dictionaries";

export function SiteFooter({ dict }: { dict: Dict }) {
  const f = dict.landing.footer;
  const nav = dict.landing.nav;

  return (
    <footer className="border-t border-border/60 bg-muted/30">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <Link href="/" className="flex items-center gap-2.5 font-heading text-lg font-bold">
            <img
              src="/logo.png"
              alt=""
              className="size-9 rounded-xl shadow-sm ring-1 ring-black/5"
            />
            {dict.brand}
          </Link>
          <p className="text-muted-foreground mt-3 max-w-sm text-sm leading-relaxed">
            {f.tagline}
          </p>
        </div>

        <div>
          <p className="mb-3 text-sm font-bold">{f.product}</p>
          <ul className="text-muted-foreground grid gap-2 text-sm">
            <li>
              <a className="hover:text-foreground transition-colors" href="#features">
                {f.features}
              </a>
            </li>
            <li>
              <a className="hover:text-foreground transition-colors" href="#pricing">
                {f.pricing}
              </a>
            </li>
            <li>
              <a className="hover:text-foreground transition-colors" href="#faq">
                {f.faq}
              </a>
            </li>
            <li>
              <Link className="hover:text-foreground transition-colors" href="/onboarding">
                {f.demo}
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="mb-3 text-sm font-bold">{f.account}</p>
          <ul className="text-muted-foreground grid gap-2 text-sm">
            <li>
              <Link className="hover:text-foreground transition-colors" href="/login">
                {f.login}
              </Link>
            </li>
            <li>
              <Link className="hover:text-foreground transition-colors" href="/sign-up">
                {f.signup}
              </Link>
            </li>
            <li>
              <Link className="hover:text-foreground transition-colors" href="/onboarding">
                {nav.cta}
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-border/60">
        <div className="text-muted-foreground mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs sm:flex-row sm:px-6">
          <p>
            {dict.brand} © {new Date().getFullYear()} — {f.rights}
          </p>
          <p>{f.madeFor}</p>
        </div>
      </div>
    </footer>
  );
}
