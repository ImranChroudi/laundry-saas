import type { Metadata } from "next";

import { requireOperational } from "@/lib/auth/guard";
import { getOrganizationFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getPlans } from "@/super-admin/plans";

import { UpgradeBoard } from "./upgrade-board";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ترقية الخطة — دار الغسيل",
};

export default async function AdminUpgradePage() {
  const [session, dict, plans] = await Promise.all([
    requireOperational(),
    getDict(),
    getPlans(),
  ]);
  const state = await getOrganizationFeatures(session.profile.organization_id);

  return (
    <UpgradeBoard
      dict={dict}
      plans={plans.filter((plan) => plan.isActive)}
      currentPlanId={state.planId}
      currentPlanName={state.planName}
    />
  );
}
