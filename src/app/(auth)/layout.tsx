import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Timer,
} from "lucide-react";

import { LanguageSwitcher } from "@/components/auth/language-switcher";
import { Button } from "@/components/ui/button";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";
import type { Dict } from "@/lib/i18n/dictionaries";

function AuthBrandPanel({ dict }: { dict: Dict }) {
  const features = [
    { icon: ShieldCheck, label: dict.authShell.secure },
    { icon: Timer, label: dict.authShell.fast },
    { icon: Sparkles, label: dict.authShell.smart },
  ];

  const bars = [38, 56, 46, 72, 60, 88, 76];

  return (
    <aside className="relative hidden overflow-hidden rounded-[2rem] bg-secondary p-8 text-white shadow-lifted lg:flex lg:flex-col lg:justify-between xl:p-9">
      {/* Brand gradient + texture */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-secondary via-primary to-sky-500"
      />
      <div
        aria-hidden="true"
        className="landing-dots absolute inset-0 opacity-25"
      />
      <div
        aria-hidden="true"
        className="absolute -end-20 -top-24 size-64 rounded-full border border-white/15"
      />
      <div
        aria-hidden="true"
        className="absolute -end-8 -top-12 size-40 rounded-full border border-white/10"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-24 -start-20 size-72 rounded-full bg-white/10 blur-3xl"
      />

      <div className="relative">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide backdrop-blur">
          <Sparkles className="size-3.5" />
          {dict.authShell.badge}
        </span>
        <h2 className="font-heading mt-5 text-3xl leading-[1.3] font-black tracking-tight">
          {dict.authShell.tagline}
        </h2>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/75">
          {dict.authShell.subtagline}
        </p>
      </div>

      {/* Decorative product preview */}
      <div
        aria-hidden="true"
        className="relative my-7 flex items-center justify-center"
      >
        <div className="relative w-full max-w-[19rem]">
          <div className="absolute -inset-6 rounded-[2.5rem] bg-white/15 blur-2xl" />

          <div className="relative rounded-2xl border border-white/20 bg-white/10 p-4 shadow-2xl shadow-black/15 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-white/60" />
                <span className="size-2 rounded-full bg-white/35" />
                <span className="size-2 rounded-full bg-white/20" />
              </div>
              <span className="rounded-full bg-emerald-300/20 px-2 py-1 text-[10px] font-bold text-emerald-50">
                <span className="flex items-center gap-1">
                  <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" />
                  <span className="h-1.5 w-9 rounded-full bg-white/45" />
                </span>
              </span>
            </div>

            <div className="mt-4 flex items-center gap-4">
              <div className="relative grid size-20 shrink-0 place-items-center rounded-full bg-white/10">
                <svg viewBox="0 0 36 36" className="size-20 -rotate-90">
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    stroke="rgba(255,255,255,0.18)"
                    strokeWidth="4"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    stroke="#6ee7b7"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray="88"
                    strokeDashoffset="24"
                  />
                </svg>
                <span
                  className="font-heading absolute text-sm font-extrabold"
                  dir="ltr"
                >
                  72%
                </span>
              </div>

              <div className="flex h-20 flex-1 items-end gap-1.5" dir="ltr">
                {bars.map((height, index) => (
                  <span
                    key={index}
                    className={
                      index === 5
                        ? "flex-1 rounded-full bg-white"
                        : "flex-1 rounded-full bg-white/35"
                    }
                    style={{ height: `${height}%` }}
                  />
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {[0, 1, 2].map((row) => (
                <div
                  key={row}
                  className="rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-2"
                >
                  <span className="block h-1.5 w-8 rounded-full bg-white/45" />
                  <span className="mt-1.5 block h-1.5 w-5 rounded-full bg-white/20" />
                </div>
              ))}
            </div>
          </div>

          <div className="absolute -end-5 -top-5 flex items-center gap-2 rounded-xl border border-white/20 bg-white/15 px-2.5 py-2 shadow-lg backdrop-blur-md">
            <span className="grid size-7 place-items-center rounded-lg bg-emerald-300/25 text-emerald-50">
              <CheckCircle2 className="size-4" />
            </span>
            <span className="space-y-1">
              <span className="block h-1.5 w-10 rounded-full bg-white/60" />
              <span className="block h-1.5 w-6 rounded-full bg-white/30" />
            </span>
          </div>

          <div className="absolute -bottom-5 -start-5 flex items-center gap-2 rounded-xl border border-white/20 bg-white/15 px-2.5 py-2 shadow-lg backdrop-blur-md">
            <span className="grid size-7 place-items-center rounded-lg bg-sky-300/25 text-sky-50">
              <Smartphone className="size-4" />
            </span>
            <span className="font-mono text-xs font-bold" dir="ltr">
              +38
            </span>
          </div>
        </div>
      </div>

      <ul className="relative grid gap-2">
        {features.map(({ icon: Icon, label }) => (
          <li
            key={label}
            className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.07] px-3.5 py-2.5 backdrop-blur-sm"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10">
              <Icon className="size-4" />
            </span>
            <span className="text-sm font-medium text-white/90">{label}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [dict, lang] = await Promise.all([getDict(), getLang()]);

  return (
    <div className="bg-background relative flex min-h-dvh flex-col overflow-hidden">
      {/* Ambient background */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="landing-grid absolute inset-0 opacity-60" />
        <div className="bg-primary/[0.07] absolute -top-44 start-1/2 h-[32rem] w-[42rem] -translate-x-1/2 rounded-full blur-3xl" />
        <div className="absolute -end-32 -bottom-48 size-[28rem] rounded-full bg-sky-400/10 blur-3xl" />
        <div className="bg-secondary/5 absolute -start-32 top-1/3 size-72 rounded-full blur-3xl" />
      </div>

      <header className="relative z-10 mx-auto flex h-20 w-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt={dict.brand}
            className="size-10 rounded-2xl shadow-sm ring-1 ring-black/5"
          />
          <span className="flex flex-col leading-none">
            <span className="font-heading text-foreground text-base font-extrabold">
              {dict.brand}
            </span>
            <span className="text-muted-foreground mt-1 hidden text-[11px] font-medium sm:block">
              {dict.authShell.footerNote}
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-1">
          <LanguageSwitcher
            lang={lang}
            dict={dict}
            className="border-border/70 bg-card/70 text-muted-foreground hover:bg-muted hover:text-foreground h-9 rounded-full border px-3 text-xs font-semibold shadow-sm backdrop-blur"
          />
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:bg-card hover:text-foreground h-9 rounded-full px-3 text-xs font-semibold"
          >
            <Link href="/">
              <ArrowLeft className="size-4 rtl:rotate-180" />
              <span className="hidden sm:inline">{dict.authShell.backHome}</span>
            </Link>
          </Button>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center px-4 py-6 sm:px-6 sm:py-8">
        <div className="mx-auto grid w-full max-w-5xl gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-stretch lg:gap-8">
          <AuthBrandPanel dict={dict} />

          <div className="animate-fade-in-up flex w-full flex-col justify-center">
            <div className="border-border/70 bg-card shadow-lifted relative overflow-hidden rounded-[1.75rem] border p-6 sm:p-8">
              <div
                aria-hidden="true"
                className="from-primary via-secondary absolute inset-x-0 top-0 h-1 bg-gradient-to-r to-sky-400"
              />
              <div
                aria-hidden="true"
                className="bg-primary/[0.07] pointer-events-none absolute -end-20 -top-20 size-48 rounded-full blur-2xl"
              />
              <div className="relative">{children}</div>
            </div>

            <p className="text-muted-foreground mt-4 flex items-center justify-center gap-1.5 text-xs">
              <ShieldCheck className="text-success size-3.5" />
              {dict.authShell.secure}
            </p>
          </div>
        </div>
      </main>

      <footer className="text-muted-foreground relative z-10 px-4 py-5 text-center text-xs">
        {dict.brand} © {new Date().getFullYear()} · {dict.authShell.footerNote}
      </footer>
    </div>
  );
}
