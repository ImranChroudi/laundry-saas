"use client";

import { Check } from "lucide-react";
import { cn } from "cn";

import type { Dict } from "@/lib/i18n/dictionaries";

import { CREATE_STEPS } from "./constants";

/** Numbered step trail shown while creating a branch. */
export function BranchWizardProgress({
  dict,
  step,
}: {
  dict: Dict;
  step: number;
}) {
  return (
    <div className="grid gap-2">
      <p className="text-muted-foreground text-xs">
        {dict.branches.stepOf
          .replace("{current}", String(step + 1))
          .replace("{total}", String(CREATE_STEPS.length))}
      </p>
      <ol className="flex items-center gap-2">
        {CREATE_STEPS.map((item, index) => {
          const done = index < step;
          const active = index === step;
          return (
            <li
              key={item.labelKey}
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
                {dict.branches[item.labelKey]}
              </span>
              {index < CREATE_STEPS.length - 1 ? (
                <span className="bg-border h-px flex-1" />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
