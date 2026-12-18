import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import { getOrganizationBillingDetails } from "@/lib/billing/queries";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getPlans } from "@/super-admin/plans";

import { UpgradeBoard } from "./upgrade-board";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ترقية الخطة — دار الغسيل",
};

export default async function AdminUpgradePage() {
  const session = await requireAdmin();
  if (session.profile.role === ROLE.SUPER_ADMIN) {
    redirect("/super-admin/plans");
  }

  const [dict, plans, details] = await Promise.all([
    getDict(),
    getPlans(),
    getOrganizationBillingDetails(session.profile.organization_id),
  ]);

  return (
    <UpgradeBoard
      dict={dict}
      plans={plans.filter(
        (plan) => plan.isActive && plan.currency === "MAD"
      )}
      clientId={process.env.PAYPAL_CLIENT_ID ?? null}
      sandbox={process.env.PAYPAL_ENV !== "live"}
      canManage={session.profile.role === ROLE.ADMIN}
      currentPlanId={details?.plan?.id ?? null}
      currentPlanName={details?.plan?.name ?? null}
      currentPlanPriceMad={details?.plan?.priceMad ?? null}
      pendingPlanId={details?.pendingPlan?.id ?? null}
      pendingPlanName={details?.pendingPlan?.name ?? null}
      pendingEffectiveAt={details?.pendingEffectiveAt ?? null}
    />
  );
}
