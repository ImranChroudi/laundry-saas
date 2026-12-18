"use client";

import { Check } from "lucide-react";
import { cn } from "cn";

import type { Dict } from "@/lib/i18n/dictionaries";

import type { OnboardingStepId } from "./types";

const STEP_LABEL: Record<
  OnboardingStepId,
  keyof Pick<
    Dict["onboarding"],
    "stepAccount" | "stepOrganization" | "stepPlan"
  >
> = {
  account: "stepAccount",
  organization: "stepOrganization",
  plan: "stepPlan",
};

/** Numbered step trail with the current step highlighted. */
export function OnboardingStepProgress({
  dict,
  steps,
  step,
}: {
  dict: Dict;
  steps: OnboardingStepId[];
  step: number;
}) {
  return (
    <div className="grid gap-2">
      <p className="text-muted-foreground text-xs">
        {dict.onboarding.stepOf
          .replace("{current}", String(step + 1))
          .replace("{total}", String(steps.length))}
      </p>
      <ol className="flex items-center gap-2">
        {steps.map((stepId, index) => {
          const done = index < step;
          const active = index === step;
          return (
            <li
              key={stepId}
              className="flex flex-1 items-center gap-2 last:flex-none"
            >
              <span
                aria-current={active ? "step" : undefined}
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold",
                  done
                    ? "border-primary bg-primary text-primary-foreground"
                    : active
                      ? "border-primary text-primary"
                      : "text-muted-foreground"
                )}
              >
                {done ? <Check className="size-3.5" /> : index + 1}
              </span>
              <span
                className={cn(
                  "whitespace-nowrap text-xs",
                  active ? "font-medium" : "text-muted-foreground"
                )}
              >
                {dict.onboarding[STEP_LABEL[stepId]]}
              </span>
              {index < steps.length - 1 ? (
                <span className="bg-border h-px flex-1" />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
