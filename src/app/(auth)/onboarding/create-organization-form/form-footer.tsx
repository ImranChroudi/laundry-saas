"use client";

import { Building2, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Dict } from "@/lib/i18n/dictionaries";

/** Back / Next on intermediate steps, Back / Create on the last one. */
export function OnboardingFormFooter({
  dict,
  pending,
  step,
  isLastStep,
  onBack,
  onNext,
}: {
  dict: Dict;
  pending: boolean;
  step: number;
  isLastStep: boolean;
  onBack: () => void;
  onNext: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      {step > 0 ? (
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={pending}
        >
          {dict.onboarding.back}
        </Button>
      ) : null}

      {isLastStep ? (
        <Button type="submit" className="flex-1" disabled={pending}>
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Building2 className="size-4" />
          )}
          {pending ? dict.onboarding.submitting : dict.onboarding.submit}
        </Button>
      ) : (
        <Button type="button" className="flex-1" onClick={onNext}>
          {dict.onboarding.next}
        </Button>
      )}
    </div>
  );
}
