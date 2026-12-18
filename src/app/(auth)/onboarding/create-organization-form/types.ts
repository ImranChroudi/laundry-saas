import type { Dict } from "@/lib/i18n/dictionaries";
import type { PlanOverview } from "@/super-admin/types";

export type OnboardingStepId = "account" | "organization" | "plan";

export type CreateOrganizationFormProps = {
  dict: Dict;
  defaultFullName: string;
  email: string;
  plans: PlanOverview[];
};

/** Raw values the wizard validates before calling the server action. */
export type OnboardingValues = {
  fullName: string;
  organizationName: string;
  slug: string;
};
