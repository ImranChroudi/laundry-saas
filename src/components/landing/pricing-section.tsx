import Link from "next/link";
import { ArrowRight, Check, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Dict } from "@/lib/i18n/dictionaries";

type Plan = {
  name: string;
  tagline: string;
  price: string;
  features: string[];
  popular?: boolean;
};

export function PricingSection({ dict }: { dict: Dict }) {
  const p = dict.landing.pricing;

  const plans: Plan[] = [
    {
      name: p.plan1Name,
      tagline: p.plan1Tagline,
      price: p.plan1Price,
      features: [
        p.plan1Feature1,
        p.plan1Feature2,
        p.plan1Feature3,
        p.plan1Feature4,
        p.plan1Feature5,
      ],
    },
    {
      name: p.plan2Name,
      tagline: p.plan2Tagline,
      price: p.plan2Price,
      popular: true,
      features: [
        p.plan2Feature1,
        p.plan2Feature2,
        p.plan2Feature3,
        p.plan2Feature4,
        p.plan2Feature5,
        p.plan2Feature6,
      ],
    },
    {
      name: p.plan3Name,
      tagline: p.plan3Tagline,
      price: p.plan3Price,
      features: [
        p.plan3Feature1,
        p.plan3Feature2,
        p.plan3Feature3,
        p.plan3Feature4,
        p.plan3Feature5,
        p.plan3Feature6,
      ],
    },
  ];

  return (
    <section id="pricing" className="scroll-mt-24 py-16 sm:py-20">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="outline" className="mb-3 bg-background/70">
            {p.eyebrow}
          </Badge>
          <h2 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
            {p.title}
          </h2>
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
            {p.description}
          </p>
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">
            <Sparkles className="size-3.5" />
            {p.trialBadge}
          </div>
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-3 lg:items-stretch">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={[
                "relative flex h-full flex-col rounded-3xl border bg-card p-6 shadow-card transition-all duration-200 hover:-translate-y-1 hover:shadow-lifted",
                plan.popular
                  ? "border-primary/40 ring-2 ring-primary/60 lg:-my-2 lg:py-8"
                  : "border-border/70",
              ].join(" ")}
            >
              {plan.popular ? (
                <span className="absolute -top-3 inset-x-0 mx-auto w-fit rounded-full bg-primary px-3 py-1 text-[11px] font-bold text-primary-foreground shadow-sm">
                  {p.popular}
                </span>
              ) : null}

              <div>
                <h3 className="font-heading text-lg font-bold">{plan.name}</h3>
                <p className="text-muted-foreground mt-1 min-h-10 text-xs leading-relaxed">
                  {plan.tagline}
                </p>
              </div>

              <div className="mt-5 flex items-end gap-1.5">
                <span className="font-heading text-4xl font-extrabold tracking-tight">
                  {plan.price}
                </span>
                <span className="text-muted-foreground pb-1 text-sm font-semibold">
                  {p.currency}
                  <span className="font-normal">{p.monthly}</span>
                </span>
              </div>

              <ul className="mt-6 grid flex-1 content-start gap-2.5">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm">
                    <span className="mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full bg-success/12 text-success">
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <Button
                asChild
                className="mt-7 h-11 w-full text-sm"
                variant={plan.popular ? "default" : "outline"}
              >
                <Link href="/onboarding">
                  {p.planCta}
                  <ArrowRight className="size-4 rtl:rotate-180" />
                </Link>
              </Button>
            </div>
          ))}
        </div>

        {/* Demo workspaces */}
        <div className="relative mt-8 overflow-hidden rounded-3xl border border-primary/25 bg-gradient-to-br from-primary via-secondary to-sky-600 p-6 text-white shadow-lifted sm:p-8">
          <div className="landing-dots pointer-events-none absolute inset-0 opacity-40" />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <h3 className="font-heading text-xl font-bold sm:text-2xl">
                {p.demoTitle}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-white/80">
                {p.demoDescription}
              </p>
              <p className="mt-3 text-xs font-medium text-white/70">{p.demoNote}</p>
            </div>
            <Button
              asChild
              size="lg"
              className="h-12 shrink-0 bg-white px-6 text-sm font-bold text-secondary hover:bg-white/90"
            >
              <Link href="/onboarding">
                <Sparkles className="size-4" />
                {p.demoCta}
                <ArrowRight className="size-4 rtl:rotate-180" />
              </Link>
            </Button>
          </div>
        </div>

        <p className="text-muted-foreground mt-5 text-center text-xs">
          {p.guarantee}
        </p>
      </div>
    </section>
  );
}
