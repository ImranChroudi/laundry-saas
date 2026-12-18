import { auth, currentUser } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { resolveSessionProfile, roleHomePath } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getPlans } from "@/super-admin/plans";

import { CreateOrganizationForm } from "./create-organization-form";

export const metadata: Metadata = {
  title: {
    default: "إنشاء مؤسسة",
    template: "%s — دار الغسيل",
  },
};

/**
 * First step after sign-up: a Clerk identity without a `profiles` row creates
 * its own organization and becomes that organization's admin.
 */
export default async function OnboardingPage() {
  const { userId } = await auth();

  // Anonymous visitors arrive here from the landing-page "demo / free trial"
  // buttons. Send them to account creation; Clerk then returns them to this
  // page (NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/onboarding).
  if (!userId) redirect("/sign-up");

  // A pre-provisioned profile is linked by e-mail on the first call; once a
  // profile exists there is nothing to onboard.
  const session = await resolveSessionProfile();
  if (session) redirect(roleHomePath(session.profile.role));

  const [dict, user, plans] = await Promise.all([
    getDict(),
    currentUser(),
    getPlans(),
  ]);
  const defaultFullName = [user?.firstName, user?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  const email =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses?.[0]?.emailAddress ??
    "";

  return (
    <div className="grid gap-6">
      <div className="space-y-1.5">
        <h1 className="font-heading text-2xl font-bold">
          {dict.onboarding.title}
        </h1>
        <p className="text-muted-foreground text-sm">
          {dict.onboarding.description}
        </p>
      </div>
      <CreateOrganizationForm
        dict={dict}
        defaultFullName={defaultFullName}
        email={email}
        plans={plans.filter((plan) => plan.isActive)}
      />
      <div className="flex justify-center">
        <SignOutButton dict={dict} />
      </div>
    </div>
  );
}
