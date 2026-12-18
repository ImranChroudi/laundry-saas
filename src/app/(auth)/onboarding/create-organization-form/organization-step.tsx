"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Dict } from "@/lib/i18n/dictionaries";

/** Step 2: the organization name and its public slug. */
export function OrganizationStep({
  dict,
  organizationName,
  slug,
  pending,
  onOrganizationNameChange,
  onSlugChange,
}: {
  dict: Dict;
  organizationName: string;
  slug: string;
  pending: boolean;
  onOrganizationNameChange: (value: string) => void;
  onSlugChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="organizationName">
          {dict.onboarding.organizationNameLabel}
        </Label>
        <Input
          id="organizationName"
          name="organizationName"
          value={organizationName}
          onChange={(event) => onOrganizationNameChange(event.target.value)}
          placeholder={dict.onboarding.organizationNamePlaceholder}
          autoComplete="organization"
          minLength={2}
          maxLength={100}
          disabled={pending}
        />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="slug">{dict.onboarding.slugLabel}</Label>
        <Input
          id="slug"
          name="slug"
          value={slug}
          onChange={(event) => onSlugChange(event.target.value)}
          placeholder={dict.onboarding.slugPlaceholder}
          dir="ltr"
          minLength={2}
          maxLength={60}
          disabled={pending}
        />
        <p className="text-muted-foreground text-xs">
          {dict.onboarding.slugHint}
        </p>
      </div>
    </div>
  );
}
