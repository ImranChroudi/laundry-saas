import { z } from "zod";

import type { Dict } from "@/lib/i18n/dictionaries";

/** Lowercase letters, digits and single hyphens: `my-laundry-2`. */
export const ORGANIZATION_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function createOrganizationSchema(dict: Dict) {
  return z.object({
    fullName: z
      .string()
      .trim()
      .min(2, dict.onboarding.fullNameMin)
      .max(80, dict.onboarding.fullNameMax),
    organizationName: z
      .string()
      .trim()
      .min(2, dict.onboarding.organizationNameMin)
      .max(100, dict.onboarding.organizationNameMax),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2, dict.onboarding.slugInvalid)
      .max(60, dict.onboarding.slugInvalid)
      .regex(ORGANIZATION_SLUG_RE, dict.onboarding.slugInvalid),
    planId: z.string().trim().min(1).max(60).optional(),
  });
}

export type CreateOrganizationValues = z.infer<
  ReturnType<typeof createOrganizationSchema>
>;
