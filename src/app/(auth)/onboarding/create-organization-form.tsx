"use client";

import { Building2, Check, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { createOrganizationAction } from "@/actions/onboarding";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { PlanOverview } from "@/super-admin/types";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Organization onboarding form.
 *
 * The slug is suggested from the organization name (or the e-mail local part
 * when the name has no Latin characters) and stays editable. The server action
 * re-validates and checks uniqueness.
 */
export function CreateOrganizationForm({
  dict,
  defaultFullName,
  email,
  plans,
}: {
  dict: Dict;
  defaultFullName: string;
  email: string;
  plans: PlanOverview[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const fallbackSlug = slugify(email.split("@")[0] ?? "");

  const [fullName, setFullName] = useState(defaultFullName);
  const [organizationName, setOrganizationName] = useState("");
  const [slug, setSlug] = useState(fallbackSlug);
  const [slugEdited, setSlugEdited] = useState(false);
  const [planId, setPlanId] = useState(plans[0]?.id ?? "starter");
  const [error, setError] = useState<string | null>(null);

  function handleOrganizationName(value: string) {
    setOrganizationName(value);
    if (!slugEdited) setSlug(slugify(value) || fallbackSlug);
  }

  function handleSlug(value: string) {
    setSlugEdited(true);
    setSlug(slugify(value));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await createOrganizationAction({
        fullName,
        organizationName,
        slug,
        planId: plans.length > 0 ? planId : undefined,
      });

      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success(dict.onboarding.success);
      router.replace(result.redirectTo);
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="fullName">{dict.onboarding.fullNameLabel}</Label>
        <Input
          id="fullName"
          name="fullName"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          placeholder={dict.onboarding.fullNamePlaceholder}
          autoComplete="name"
          required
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

      <div className="grid gap-1.5">
        <Label htmlFor="organizationName">
          {dict.onboarding.organizationNameLabel}
        </Label>
        <Input
          id="organizationName"
          name="organizationName"
          value={organizationName}
          onChange={(event) => handleOrganizationName(event.target.value)}
          placeholder={dict.onboarding.organizationNamePlaceholder}
          autoComplete="organization"
          required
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
          onChange={(event) => handleSlug(event.target.value)}
          placeholder={dict.onboarding.slugPlaceholder}
          dir="ltr"
          pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
          required
          minLength={2}
          maxLength={60}
          disabled={pending}
        />
        <p className="text-muted-foreground text-xs">
          {dict.onboarding.slugHint}
        </p>
      </div>

      {plans.length > 0 ? (
        <div className="grid gap-1.5">
          <Label>{dict.onboarding.planLabel}</Label>
          <div className="grid gap-2">
            {plans.map((plan) => {
              const selected = plan.id === planId;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setPlanId(plan.id)}
                  disabled={pending}
                  className={cn(
                    "flex items-start justify-between gap-3 rounded-xl border p-3 text-start transition-colors",
                    selected
                      ? "border-primary/50 bg-primary/5 ring-1 ring-primary/30"
                      : "hover:bg-muted/50"
                  )}
                >
                  <span className="grid gap-0.5">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      {plan.name}
                      {selected ? (
                        <Check className="text-primary size-4" />
                      ) : null}
                    </span>
                    {plan.description ? (
                      <span className="text-muted-foreground text-xs">
                        {plan.description}
                      </span>
                    ) : null}
                    <span className="text-muted-foreground text-xs">
                      {plan.features.length}{" "}
                      {dict.onboarding.planFeatureCount}
                    </span>
                  </span>
                  <span className="whitespace-nowrap text-sm font-semibold">
                    {formatMoney(dict, plan.price)}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-muted-foreground text-xs">
            {dict.onboarding.planHint}
          </p>
        </div>
      ) : (
        <p className="text-muted-foreground text-xs">
          {dict.onboarding.noPlans}
        </p>
      )}

      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Building2 className="size-4" />
        )}
        {pending ? dict.onboarding.submitting : dict.onboarding.submit}
      </Button>
    </form>
  );
}
