"use client";

import { Lock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "cn";
import { FEATURE_KEYS } from "@/lib/features";
import type { Dict } from "@/lib/i18n/dictionaries";

import { FeatureIcon } from "./feature-icon";

/**
 * Multi-select list of feature keys, used by the super-admin plan editor.
 * Keys in `lockedKeys` are shown but cannot be selected (e.g. features not
 * included in an organization's plan).
 */
export function FeatureChecklist({
  dict,
  value,
  onChange,
  lockedKeys = [],
  disabled = false,
}: {
  dict: Dict;
  value: string[];
  onChange: (next: string[]) => void;
  lockedKeys?: string[];
  disabled?: boolean;
}) {
  const selected = new Set(value);
  const locked = new Set(lockedKeys);

  return (
    <div className="grid gap-2">
      {FEATURE_KEYS.map((key) => {
        const meta = dict.features.catalog[key];
        const isLocked = locked.has(key);
        const isChecked = selected.has(key);

        return (
          <label
            key={key}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
              isChecked && !isLocked && "border-primary/40 bg-primary/5",
              (isLocked || disabled) && "cursor-not-allowed opacity-70"
            )}
          >
            <Checkbox
              checked={isChecked && !isLocked}
              disabled={disabled || isLocked}
              onCheckedChange={(checked) => {
                if (disabled || isLocked) return;
                onChange(
                  checked
                    ? [...value.filter((item) => item !== key), key]
                    : value.filter((item) => item !== key)
                );
              }}
              className="mt-0.5"
            />
            <span className="bg-muted grid size-8 shrink-0 place-items-center rounded-lg">
              <FeatureIcon feature={key} className="size-4" />
            </span>
            <span className="grid flex-1 gap-0.5">
              <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {meta.label}
                {isLocked ? (
                  <Badge variant="outline" className="gap-1 text-[10px]">
                    <Lock className="size-3" />
                    {dict.features.notIncluded}
                  </Badge>
                ) : null}
              </span>
              <span className="text-muted-foreground text-xs">
                {meta.description}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
