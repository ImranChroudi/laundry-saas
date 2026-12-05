import { ChevronDown } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { Dict } from "@/lib/i18n/dictionaries";

export function FaqSection({ dict }: { dict: Dict }) {
  const f = dict.landing.faq;

  const items = [
    { q: f.q1, a: f.a1 },
    { q: f.q2, a: f.a2 },
    { q: f.q3, a: f.a3 },
    { q: f.q4, a: f.a4 },
    { q: f.q5, a: f.a5 },
  ];

  return (
    <section id="faq" className="scroll-mt-24 py-16 sm:py-20">
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        <div className="text-center">
          <Badge variant="outline" className="mb-3 bg-background/70">
            {f.eyebrow}
          </Badge>
          <h2 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
            {f.title}
          </h2>
        </div>

        <div className="mt-8 grid gap-3">
          {items.map((item) => (
            <details
              key={item.q}
              className="group rounded-2xl border border-border/70 bg-card px-5 shadow-card transition-shadow open:shadow-card-hover"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                <span>{item.q}</span>
                <ChevronDown className="text-muted-foreground size-4 shrink-0 transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <p className="text-muted-foreground pb-4 text-sm leading-relaxed">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
