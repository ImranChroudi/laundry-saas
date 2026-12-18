"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { createOrganizationAction } from "@/actions/onboarding";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { PlanOverview } from "@/super-admin/types";

import type { OnboardingStepId } from "./types";
import { slugify, validateOnboardingStep } from "./utils";

/**
 * State of the onboarding wizard: the step index, the field values, the
 * client-side validation and the final server-action call.
 */
export function useCreateOrganizationForm({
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

  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState(defaultFullName);
  const [organizationName, setOrganizationName] = useState("");
  const [slug, setSlug] = useState(fallbackSlug);
  const [slugEdited, setSlugEdited] = useState(false);
  const [planId, setPlanId] = useState(plans[0]?.id ?? "starter");
  const [error, setError] = useState<string | null>(null);

  const steps: OnboardingStepId[] =
    plans.length > 0
      ? ["account", "organization", "plan"]
      : ["account", "organization"];
  const currentStep = steps[step];
  const isLastStep = step === steps.length - 1;

  function handleOrganizationName(value: string) {
    setOrganizationName(value);
    if (!slugEdited) setSlug(slugify(value) || fallbackSlug);
  }

  function handleSlug(value: string) {
    setSlugEdited(true);
    setSlug(slugify(value));
  }

  function goNext() {
    const message = validateOnboardingStep(
      currentStep,
      { fullName, organizationName, slug },
      dict
    );
    setError(message);
    if (message) return;
    setStep((value) => Math.min(value + 1, steps.length - 1));
  }

  function goBack() {
    setError(null);
    setStep((value) => Math.max(value - 1, 0));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    for (const stepId of steps) {
      const message = validateOnboardingStep(
        stepId,
        { fullName, organizationName, slug },
        dict
      );
      if (message) {
        setError(message);
        setStep(steps.indexOf(stepId));
        return;
      }
    }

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

  return {
    steps,
    step,
    currentStep,
    isLastStep,
    pending,
    fullName,
    organizationName,
    slug,
    planId,
    error,
    setFullName,
    setPlanId,
    handleOrganizationName,
    handleSlug,
    goNext,
    goBack,
    handleSubmit,
  };
}
