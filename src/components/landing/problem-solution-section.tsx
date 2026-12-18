"use client";

import { useEffect, useRef } from "react";
import {
  ArrowDown,
  ArrowRight,
  BadgeCheck,
  Building2,
  Clock,
  Gauge,
  NotebookPen,
  Smartphone,
  TriangleAlert,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Dict } from "@/lib/i18n/dictionaries";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

type StoryStep = {
  problemIcon: LucideIcon;
  problemTitle: string;
  problemDescription: string;
  solutionIcon: LucideIcon;
  solutionTitle: string;
  solutionDescription: string;
};

/**
 * Long scroll-driven story: every problem appears, holds, then flips into the
 * matching solution. The stage is sticky on desktop; mobile and
 * `prefers-reduced-motion` users get the same content as a plain stacked list.
 */
export function ProblemSolutionSection({ dict }: { dict: Dict }) {
  const p = dict.landing.problems;
  const sectionRef = useRef<HTMLElement>(null);

  const steps: StoryStep[] = [
    {
      problemIcon: NotebookPen,
      problemTitle: p.problem1Title,
      problemDescription: p.problem1Description,
      solutionIcon: Building2,
      solutionTitle: p.solution1Title,
      solutionDescription: p.solution1Description,
    },
    {
      problemIcon: TriangleAlert,
      problemTitle: p.problem2Title,
      problemDescription: p.problem2Description,
      solutionIcon: Gauge,
      solutionTitle: p.solution2Title,
      solutionDescription: p.solution2Description,
    },
    {
      problemIcon: Wallet,
      problemTitle: p.problem3Title,
      problemDescription: p.problem3Description,
      solutionIcon: BadgeCheck,
      solutionTitle: p.solution3Title,
      solutionDescription: p.solution3Description,
    },
    {
      problemIcon: Clock,
      problemTitle: p.problem4Title,
      problemDescription: p.problem4Description,
      solutionIcon: Smartphone,
      solutionTitle: p.solution4Title,
      solutionDescription: p.solution4Description,
    },
  ];

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();

      mm.add(
        "(min-width: 768px) and (prefers-reduced-motion: no-preference)",
        () => {
          const cards = gsap.utils.toArray<HTMLElement>(
            "[data-story-card]",
            section
          );
          const dots = gsap.utils.toArray<HTMLElement>(
            "[data-story-dot]",
            section
          );
          const bar = section.querySelector<HTMLElement>("[data-story-bar]");
          const hint = section.querySelector<HTMLElement>("[data-story-hint]");

          if (!cards.length) return;

          gsap.set(cards, { autoAlpha: 0, y: 48 });

          const timeline = gsap.timeline({
            defaults: { ease: "power1.inOut" },
            scrollTrigger: {
              trigger: section,
              start: "top top",
              end: "bottom bottom",
              scrub: 0.7,
              invalidateOnRefresh: true,
              onUpdate: (self) => {
                const index = Math.min(
                  cards.length - 1,
                  Math.floor(self.progress * cards.length)
                );
                dots.forEach((dot, i) => {
                  dot.dataset.active = i <= index ? "true" : "false";
                });
                if (bar) gsap.set(bar, { width: `${self.progress * 100}%` });
                if (hint) {
                  gsap.set(hint, { autoAlpha: self.progress > 0.02 ? 0 : 1 });
                }
              },
            },
          });

          cards.forEach((card, i) => {
            const flip = card.querySelector<HTMLElement>("[data-story-flip]");

            // Reveal the problem, let it land, flip to the solution, hold it.
            timeline.to(card, { autoAlpha: 1, y: 0, duration: 0.45 });
            timeline.to({}, { duration: 0.55 });
            if (flip) timeline.to(flip, { rotationY: 180, duration: 0.75 });
            timeline.to({}, { duration: 1.15 });
            if (i < cards.length - 1) {
              timeline.to(card, { autoAlpha: 0, y: -48, duration: 0.45 });
            }
          });

          return () => {
            gsap.set(cards, { clearProps: "all" });
          };
        }
      );

      return () => mm.revert();
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <>
      <section
        ref={sectionRef}
        id="story"
        aria-labelledby="story-title"
        className="relative border-y border-border/60 bg-secondary text-white motion-safe:md:h-[420svh]"
      >
        <div className="relative mx-auto flex w-full max-w-6xl flex-col overflow-x-clip px-4 py-12 sm:px-6 motion-safe:md:sticky motion-safe:md:top-0 motion-safe:md:h-svh motion-safe:md:justify-center motion-safe:md:py-8">
          <div className="landing-grid pointer-events-none absolute inset-0 opacity-[0.12]" />
          <div className="pointer-events-none absolute -top-24 start-1/4 size-[24rem] rounded-full bg-primary/25 blur-3xl" />
          <div className="pointer-events-none absolute end-0 bottom-0 size-[20rem] rounded-full bg-success/10 blur-3xl" />

          <div className="relative mx-auto max-w-2xl text-center">
            <Badge
              variant="outline"
              className="mb-3 border-white/20 bg-white/5 text-white/80"
            >
              {p.eyebrow}
            </Badge>
            <h2
              id="story-title"
              className="font-heading text-3xl font-extrabold tracking-tight text-white sm:text-4xl"
            >
              {p.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/65 sm:text-base">
              {p.description}
            </p>
          </div>

          <div
            className="relative mt-8 grid gap-4 motion-safe:md:mt-8 motion-safe:md:min-h-0 motion-safe:md:flex-1 motion-safe:md:place-items-center"
            role="list"
          >
            {steps.map((step, index) => {
              const ProblemIcon = step.problemIcon;
              const SolutionIcon = step.solutionIcon;

              return (
                <article
                  key={step.problemTitle}
                  data-story-card
                  role="listitem"
                  className="relative w-full rounded-3xl border border-white/10 bg-white/[0.06] p-6 shadow-lifted backdrop-blur-sm sm:p-8 motion-safe:md:col-start-1 motion-safe:md:row-start-1 motion-safe:md:mx-auto motion-safe:md:max-w-2xl motion-safe:md:invisible motion-safe:md:[perspective:1600px]"
                >
                  <div
                    data-story-flip
                    className="motion-safe:md:grid motion-safe:md:[transform-style:preserve-3d]"
                  >
                    {/* Problem face */}
                    <div className="motion-safe:md:col-start-1 motion-safe:md:row-start-1 motion-safe:md:[backface-visibility:hidden]">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning/15 text-warning">
                          <ProblemIcon className="size-4" />
                        </span>
                        <span className="text-warning text-[11px] font-semibold tracking-[0.18em] uppercase">
                          {p.problemLabel}
                        </span>
                        <span className="ms-auto font-mono text-[11px] tabular-nums text-white/35">
                          {String(index + 1).padStart(2, "0")} /{" "}
                          {String(steps.length).padStart(2, "0")}
                        </span>
                      </div>
                      <h3 className="font-heading mt-4 text-xl font-bold text-white sm:text-2xl">
                        {step.problemTitle}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/65 sm:text-base">
                        {step.problemDescription}
                      </p>
                    </div>

                    {/* Solution face */}
                    <div className="mt-5 border-t border-white/10 pt-5 motion-safe:md:col-start-1 motion-safe:md:row-start-1 motion-safe:md:mt-0 motion-safe:md:border-0 motion-safe:md:pt-0 motion-safe:md:[backface-visibility:hidden] motion-safe:md:[transform:rotateY(180deg)]">
                      <div className="flex items-center gap-2.5">
                        <span className="bg-success/15 text-success grid size-9 shrink-0 place-items-center rounded-xl">
                          <SolutionIcon className="size-4" />
                        </span>
                        <span className="text-success text-[11px] font-semibold tracking-[0.18em] uppercase">
                          {p.solutionLabel}
                        </span>
                        <span className="ms-auto font-mono text-[11px] tabular-nums text-white/35">
                          {String(index + 1).padStart(2, "0")} /{" "}
                          {String(steps.length).padStart(2, "0")}
                        </span>
                      </div>
                      <h3 className="font-heading mt-4 text-xl font-bold text-white sm:text-2xl">
                        {step.solutionTitle}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/65 sm:text-base">
                        {step.solutionDescription}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="relative mt-6 hidden items-center gap-3 motion-safe:md:flex">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
              <div
                data-story-bar
                className="bg-success h-full w-0 rounded-full"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {steps.map((step, index) => (
                <span
                  key={step.problemTitle}
                  data-story-dot
                  data-active={index === 0 ? "true" : "false"}
                  className="h-1.5 w-4 rounded-full bg-white/20 transition-colors data-[active=true]:bg-white"
                />
              ))}
            </div>
          </div>

          <p
            data-story-hint
            className="relative mt-6 hidden items-center justify-center gap-2 text-xs text-white/50 motion-safe:md:flex"
          >
            <ArrowDown className="size-3.5 animate-bounce" />
            {p.scrollHint}
          </p>
        </div>
      </section>

      <section className="border-b border-border/60 py-14 sm:py-16">
        <div className="mx-auto w-full max-w-2xl px-4 text-center sm:px-6">
          <h2 className="font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">
            {p.closingTitle}
          </h2>
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
            {p.closingDescription}
          </p>
          <div className="mt-6">
            <Button asChild variant="outline">
              <a href="#pricing">
                {p.closingCta}
                <ArrowRight className="size-4 rtl:rotate-180" />
              </a>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
