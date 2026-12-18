import type { Dict } from "@/lib/i18n/dictionaries";
import { ORGANIZATION_SLUG_RE } from "@/lib/validators/onboarding";

import type { OnboardingStepId, OnboardingValues } from "./types";

/** Suggest a slug from free text: lowercase, no accents, single hyphens. */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Client-side check for one step. The server action re-validates everything,
 * so this only keeps the wizard from advancing with an obvious mistake.
 */
export function validateOnboardingStep(
  stepId: OnboardingStepId,
  values: OnboardingValues,
  dict: Dict
): string | null {
  if (stepId === "account") {
    const name = values.fullName.trim();
    if (name.length < 2) return dict.onboarding.fullNameMin;
    if (name.length > 80) return dict.onboarding.fullNameMax;
  }

  if (stepId === "organization") {
    const name = values.organizationName.trim();
    if (name.length < 2) return dict.onboarding.organizationNameMin;
    if (name.length > 100) return dict.onboarding.organizationNameMax;
    if (!ORGANIZATION_SLUG_RE.test(values.slug)) {
      return dict.onboarding.slugInvalid;
    }
  }

  return null;
}
