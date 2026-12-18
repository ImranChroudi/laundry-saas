"use client";

import { Check } from "lucide-react";
import { cn } from "cn";

import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { PlanOverview } from "@/super-admin/types";

/** Step 3: pick the subscription plan (skipped when none are available). */
export function PlanStep({
  dict,
  plans,
  planId,
  pending,
  onSelect,
}: {
  dict: Dict;
  plans: PlanOverview[];
  planId: string;
  pending: boolean;
  onSelect: (planId: string) => void;
}) {
  return (
    <div className="grid gap-2">
      <Label>{dict.onboarding.planLabel}</Label>
      {plans.map((plan) => {
        const selected = plan.id === planId;
        return (
          <button
            key={plan.id}
            type="button"
            onClick={() => onSelect(plan.id)}
            disabled={pending}
            className={cn(
              "flex items-start justify-between gap-3 rounded-xl border p-3 text-start transition-colors",
              selected
                ? "border-primary/50 bg-primary/5 ring-primary/30 ring-1"
                : "hover:bg-muted/50"
            )}
          >
            <span className="grid gap-0.5">
              <span className="flex items-center gap-2 text-sm font-medium">
                {plan.name}
                {selected ? <Check className="text-primary size-4" /> : null}
              </span>
              {plan.description ? (
                <span className="text-muted-foreground text-xs">
                  {plan.description}
                </span>
              ) : null}
              <span className="text-muted-foreground text-xs">
                {plan.features.length} {dict.onboarding.planFeatureCount}
              </span>
            </span>
            <span className="whitespace-nowrap text-sm font-semibold">
              {formatMoney(dict, plan.price)}
            </span>
          </button>
        );
      })}
      <p className="text-muted-foreground text-xs">
        {dict.onboarding.planHint}
      </p>
    </div>
  );
}
