"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Dict } from "@/lib/i18n/dictionaries";

/** Step 1: the person's name and their (read-only) Clerk e-mail. */
export function AccountStep({
  dict,
  fullName,
  email,
  pending,
  onFullNameChange,
}: {
  dict: Dict;
  fullName: string;
  email: string;
  pending: boolean;
  onFullNameChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="fullName">{dict.onboarding.fullNameLabel}</Label>
        <Input
          id="fullName"
          name="fullName"
          value={fullName}
          onChange={(event) => onFullNameChange(event.target.value)}
          placeholder={dict.onboarding.fullNamePlaceholder}
          autoComplete="name"
          minLength={2}
          maxLength={80}
          disabled={pending}
        />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="email">{dict.onboarding.emailLabel}</Label>
        <Input
          id="email"
          name="email"
          value={email}
          readOnly
          dir="ltr"
          className="bg-muted/50 text-muted-foreground"
        />
      </div>
    </div>
  );
}
