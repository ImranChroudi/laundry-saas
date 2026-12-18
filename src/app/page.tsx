import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  Laptop,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tablet,
  UserCheck,
  Wallet,
} from "lucide-react";

import { DashboardPreview } from "@/components/landing/dashboard-preview";
import { FaqSection } from "@/components/landing/faq-section";
import { LandingHeader } from "@/components/landing/landing-header";
import { PricingSection } from "@/components/landing/pricing-section";
import { ProblemSolutionSection } from "@/components/landing/problem-solution-section";
import { SiteFooter } from "@/components/landing/site-footer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { redirectIfAuthenticated } from "@/lib/auth/guard";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDict();
  const title = `${dict.brand} — ${dict.landing.metaTitle}`;

  return {
    title,
    description: dict.landing.metaDescription,
    openGraph: {
      title,
      description: dict.landing.metaDescription,
      siteName: dict.brand,
      locale: dict.locale === "ar" ? "ar_MA" : "fr_MA",
      type: "website",
    },
  };
}

export default async function Home() {
  const state = await redirectIfAuthenticated();
  if (state === "no_access") redirect("/login?error=no_access");

  const [dict, lang] = await Promise.all([getDict(), getLang()]);
  const l = dict.landing;

  const features = [
    {
      icon: ShoppingBag,
      title: l.features.ordersTitle,
      description: l.features.ordersDescription,
    },
    {
      icon: UserCheck,
      title: l.features.attendanceTitle,
      description: l.features.attendanceDescription,
    },
    {
      icon: Wallet,
      title: l.features.cashTitle,
      description: l.features.cashDescription,
    },
    {
      icon: Building2,
      title: l.features.branchesTitle,
      description: l.features.branchesDescription,
    },
    {
      icon: BarChart3,
      title: l.features.reportsTitle,
      description: l.features.reportsDescription,
    },
    {
      icon: ShieldCheck,
      title: l.features.rolesTitle,
      description: l.features.rolesDescription,
    },
  ];

  const stats = [
    { value: l.stats.setupValue, label: l.stats.setup },
    { value: l.stats.trialValue, label: l.stats.trial },
    { value: l.stats.branchesValue, label: l.stats.branches },
    { value: l.stats.devicesValue, label: l.stats.devices },
  ];

  const steps = [
    { title: l.how.step1Title, description: l.how.step1Description },
    { title: l.how.step2Title, description: l.how.step2Description },
    { title: l.how.step3Title, description: l.how.step3Description },
  ];

  const devices = [
    {
      icon: Smartphone,
      title: l.devices.phoneTitle,
      description: l.devices.phoneDescription,
      mockup: (
        <div className="relative flex h-28 w-14 flex-col rounded-[0.9rem] border-[3px] border-foreground/15 bg-background p-1.5 shadow-sm">
          <span className="mx-auto mb-1.5 h-1 w-4 rounded-full bg-foreground/15" />
          <div className="h-4 rounded bg-primary/20" />
          <div className="mt-1 h-2 rounded bg-muted" />
          <div className="mt-1 h-2 rounded bg-muted" />
          <div className="mt-1 h-6 rounded bg-secondary/20" />
          <div className="mt-auto h-1 w-6 self-center rounded-full bg-foreground/10" />
        </div>
      ),
    },
    {
      icon: Tablet,
      title: l.devices.tabletTitle,
      description: l.devices.tabletDescription,
      mockup: (
        <div className="relative flex h-28 w-[5.5rem] flex-col rounded-[0.7rem] border-[3px] border-foreground/15 bg-background p-1.5 shadow-sm">
          <div className="flex gap-1">
            <div className="h-3 w-8 rounded bg-primary/20" />
            <div className="h-3 flex-1 rounded bg-muted" />
          </div>
          <div className="mt-1 grid grid-cols-2 gap-1">
            <div className="h-8 rounded bg-muted/70" />
            <div className="h-8 rounded bg-secondary/20" />
          </div>
          <div className="mt-1 h-2 rounded bg-muted" />
          <div className="mt-1 h-2 w-2/3 rounded bg-muted" />
        </div>
      ),
    },
    {
      icon: Laptop,
      title: l.devices.laptopTitle,
      description: l.devices.laptopDescription,
      mockup: (
        <div className="flex flex-col items-center">
          <div className="relative flex h-20 w-32 flex-col rounded-t-[0.5rem] border-[3px] border-b-0 border-foreground/15 bg-background p-1.5 shadow-sm">
            <div className="flex gap-1">
              <div className="h-2 w-10 rounded bg-primary/20" />
              <div className="h-2 flex-1 rounded bg-muted" />
            </div>
            <div className="mt-1 flex gap-1">
              <div className="h-5 flex-1 rounded bg-muted/70" />
              <div className="h-5 flex-1 rounded bg-muted/70" />
              <div className="h-5 flex-1 rounded bg-muted/70" />
            </div>
            <div className="mt-1 h-4 rounded bg-secondary/15" />
          </div>
          <div className="h-1.5 w-36 rounded-b-[0.4rem] bg-foreground/15" />
        </div>
      ),
    },
  ];

  const softwareSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: dict.brand,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: l.metaDescription,
    offers: [
      {
        "@type": "Offer",
        name: l.pricing.plan1Name,
        price: l.pricing.plan1Price,
        priceCurrency: "MAD",
      },
      {
        "@type": "Offer",
        name: l.pricing.plan2Name,
        price: l.pricing.plan2Price,
        priceCurrency: "MAD",
      },
      {
        "@type": "Offer",
        name: l.pricing.plan3Name,
        price: l.pricing.plan3Price,
        priceCurrency: "MAD",
      },
    ],
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareSchema) }}
      />
      <LandingHeader dict={dict} lang={lang} />

      <main className="flex-1">
        {/* ---------------- Hero ---------------- */}
        <section className="relative overflow-hidden">
          <div className="landing-grid pointer-events-none absolute inset-0" />
          <div className="pointer-events-none absolute -top-24 start-1/4 size-[26rem] rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute -top-10 end-0 size-[22rem] rounded-full bg-secondary/10 blur-3xl" />

          <div className="relative mx-auto grid w-full max-w-6xl gap-14 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.02fr_1fr] lg:items-center lg:gap-12 lg:pb-24 lg:pt-20">
            <div className="animate-fade-in-up">
              <Badge variant="outline" className="mb-5 gap-1.5 bg-background/70 py-1">
                <Sparkles className="size-3.5 text-primary" />
                {l.hero.badge}
              </Badge>

              <h1 className="font-heading text-4xl font-extrabold leading-[1.18] tracking-tight sm:text-5xl xl:text-[3.6rem]">
                {l.hero.title}{" "}
                <span className="bg-gradient-to-br from-primary via-secondary to-sky-500 bg-clip-text text-transparent">
                  {l.hero.titleHighlight}
                </span>
              </h1>

              <p className="text-muted-foreground mt-5 max-w-xl text-base leading-relaxed sm:text-lg">
                {l.hero.description}
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button asChild size="lg" className="h-12 px-6 text-base shadow-lifted">
                  <Link href="/onboarding">
                    {l.hero.primaryCta}
                    <ArrowRight className="size-4 rtl:rotate-180" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-12 bg-background/70 px-6 text-base"
                >
                  <a href="#features">{l.hero.secondaryCta}</a>
                </Button>
              </div>

              <p className="text-muted-foreground mt-4 text-xs">{l.hero.note}</p>

              <ul className="text-muted-foreground mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs">
                {[l.hero.trust1, l.hero.trust2, l.hero.trust3].map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <span className="grid size-4 place-items-center rounded-full bg-success/12 text-success">
                      <Check className="size-2.5" strokeWidth={3} />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="animate-fade-in-up lg:ps-4" style={{ animationDelay: "120ms" }}>
              <DashboardPreview dict={dict} />
            </div>
          </div>
        </section>

        {/* ---------------- Stats ---------------- */}
        <section className="border-y border-border/60 bg-card/40">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-x-4 gap-y-8 px-4 py-9 sm:grid-cols-4 sm:px-6">
            {stats.map((stat) => (
              <div key={stat.label} className="text-center">
                <p className="font-heading text-3xl font-extrabold tracking-tight text-primary sm:text-4xl">
                  {stat.value}
                </p>
                <p className="text-muted-foreground mt-1 text-xs sm:text-sm">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ---------------- Features ---------------- */}
        <section id="features" className="scroll-mt-24 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="outline" className="mb-3 bg-background/70">
                {l.features.eyebrow}
              </Badge>
              <h2 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                {l.features.title}
              </h2>
              <p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
                {l.features.description}
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, description }) => (
                <div
                  key={title}
                  className="group rounded-2xl border border-border/70 bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover"
                >
                  <span className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-primary/15 to-secondary/10 text-primary ring-1 ring-primary/10 transition-colors group-hover:from-primary group-hover:to-secondary group-hover:text-primary-foreground">
                    <Icon className="size-5" />
                  </span>
                  <h3 className="font-heading mt-4 text-base font-bold">{title}</h3>
                  <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
                    {description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------- Showcase ---------------- */}
        <section className="bg-muted/25 py-16 sm:py-20">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
            <div>
              <Badge variant="outline" className="mb-3 bg-background/70">
                {l.showcase.eyebrow}
              </Badge>
              <h2 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                {l.showcase.title}
              </h2>
              <p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
                {l.showcase.description}
              </p>
              <ul className="mt-6 grid gap-3">
                {[l.showcase.point1, l.showcase.point2, l.showcase.point3, l.showcase.point4].map(
                  (point) => (
                    <li key={point} className="flex items-center gap-2.5 text-sm font-medium">
                      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                      {point}
                    </li>
                  )
                )}
              </ul>
            </div>

            {/* Attendance + cash widget */}
            <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
              <div className="pointer-events-none absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-secondary/15 via-primary/10 to-sky-400/15 blur-2xl" />
              <div className="rounded-3xl border border-border/70 bg-card p-5 shadow-lifted">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-heading text-sm font-bold">{l.showcase.attendanceToday}</p>
                    <p className="text-muted-foreground text-xs">
                      {l.showcase.attendanceValue}
                    </p>
                  </div>
                  <Badge variant="success" className="gap-1">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    {l.showcase.statusReady}
                  </Badge>
                </div>

                <div className="mt-4 grid gap-2">
                  {[
                    { initials: "A", time: "08:02", late: false },
                    { initials: "S", time: "08:15", late: false },
                    { initials: "M", time: "09:07", late: true },
                  ].map((row) => (
                    <div
                      key={row.initials}
                      className="flex items-center justify-between rounded-xl border border-border/50 bg-background/60 px-3 py-2.5"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="grid size-8 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                          {row.initials}
                        </span>
                        <span className="text-xs font-medium">
                          {row.late ? l.showcase.late : l.showcase.checkIn}
                        </span>
                      </span>
                      <span className="flex items-center gap-2 text-xs">
                        <span className="text-muted-foreground" dir="ltr">
                          {row.time}
                        </span>
                        <span
                          className={`size-2 rounded-full ${
                            row.late ? "bg-amber-400" : "bg-emerald-500"
                          }`}
                        />
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-secondary p-3 text-secondary-foreground">
                    <p className="text-[10px] text-white/70">{l.showcase.revenue}</p>
                    <p className="font-heading mt-1 text-lg font-extrabold" dir="ltr">
                      4 850
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/60 bg-background/60 p-3">
                    <p className="text-muted-foreground text-[10px]">{l.showcase.completed}</p>
                    <p className="font-heading mt-1 text-lg font-extrabold text-success" dir="ltr">
                      32
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------- How it works ---------------- */}
        <section id="how" className="scroll-mt-24 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="outline" className="mb-3 bg-background/70">
                {l.how.eyebrow}
              </Badge>
              <h2 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                {l.how.title}
              </h2>
              <p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
                {l.how.description}
              </p>
            </div>

            <div className="relative mt-10 grid gap-4 md:grid-cols-3">
              {steps.map((step, index) => (
                <div
                  key={step.title}
                  className="relative rounded-2xl border border-border/70 bg-card p-5 shadow-card"
                >
                  <span className="font-heading pointer-events-none absolute end-4 top-2 text-5xl font-extrabold text-primary/[0.07]">
                    {index + 1}
                  </span>
                  <span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-sm font-bold text-primary">
                    {index + 1}
                  </span>
                  <h3 className="font-heading mt-4 text-base font-bold">{step.title}</h3>
                  <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------- Devices ---------------- */}
        <section id="devices" className="scroll-mt-24 border-y border-border/60 bg-muted/25 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="outline" className="mb-3 bg-background/70">
                {l.devices.eyebrow}
              </Badge>
              <h2 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                {l.devices.title}
              </h2>
              <p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
                {l.devices.description}
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              {devices.map(({ icon: Icon, title, description, mockup }) => (
                <div
                  key={title}
                  className="group overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover"
                >
                  <div
                    aria-hidden="true"
                    className="flex h-40 items-center justify-center bg-gradient-to-br from-primary/[0.07] via-muted/30 to-secondary/[0.08]"
                  >
                    {mockup}
                  </div>
                  <div className="p-5">
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                        <Icon className="size-4" />
                      </span>
                      <h3 className="font-heading text-base font-bold">{title}</h3>
                    </div>
                    <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                      {description}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-muted-foreground mt-6 text-center text-xs">
              {l.devices.note}
            </p>
          </div>
        </section>

        {/* ---------------- Problems → solutions ---------------- */}
        <ProblemSolutionSection dict={dict} />

        {/* ---------------- Pricing ---------------- */}
        <PricingSection dict={dict} />

        {/* ---------------- FAQ ---------------- */}
        <FaqSection dict={dict} />

        {/* ---------------- Final CTA ---------------- */}
        <section className="pb-20">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-secondary via-primary to-sky-600 px-6 py-12 text-center text-white shadow-lifted sm:px-12 sm:py-16">
              <div className="landing-dots pointer-events-none absolute inset-0 opacity-40" />
              <div className="pointer-events-none absolute -top-24 start-1/2 size-72 -translate-x-1/2 rounded-full bg-white/10 blur-3xl" />
              <div className="relative">
                <h2 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {l.cta.title}
                </h2>
                <p className="mx-auto mt-3 max-w-xl text-sm text-white/80 sm:text-base">
                  {l.cta.description}
                </p>
                <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Button
                    asChild
                    size="lg"
                    className="h-12 bg-white px-6 text-sm font-bold text-secondary hover:bg-white/90"
                  >
                    <Link href="/onboarding">
                      {l.cta.button}
                      <ArrowRight className="size-4 rtl:rotate-180" />
                    </Link>
                  </Button>
                  <Link
                    href="/login"
                    className="text-sm font-medium text-white/80 underline-offset-4 hover:text-white hover:underline"
                  >
                    {l.cta.login}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter dict={dict} />
    </div>
  );
}
