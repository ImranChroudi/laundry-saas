import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Card, CardContent } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import { getOrganizationBillingDetails } from "@/lib/billing/queries";
import { getDict } from "@/lib/i18n/get-dictionary";

import { BillingBoard } from "./billing-board";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "الفاتورة والاشتراك — دار الغسيل",
};

/**
 * Tenant billing screen. Reachable even when the organization is blocked by
 * billing (`allowBillingBlocked`) so the admin can pay and restore access.
 */
export default async function AdminBillingPage() {
  const session = await requireAdmin({ allowBillingBlocked: true });

  if (session.profile.role === ROLE.SUPER_ADMIN) {
    redirect("/super-admin/billing");
  }

  const [dict, details] = await Promise.all([
    getDict(),
    getOrganizationBillingDetails(session.profile.organization_id),
  ]);

  if (!details) {
    return (
      <Card>
        <CardContent className="text-muted-foreground py-10 text-center text-sm">
          {dict.billing.genericError}
        </CardContent>
      </Card>
    );
  }

  const now = new Date();
  const pendingEffective =
    !!details.pendingPlan &&
    !!details.pendingEffectiveAt &&
    new Date(details.pendingEffectiveAt).getTime() <= now.getTime();
  const duePlan = pendingEffective ? details.pendingPlan : details.plan;

  return (
    <BillingBoard
      dict={dict}
      clientId={process.env.PAYPAL_CLIENT_ID ?? null}
      sandbox={process.env.PAYPAL_ENV !== "live"}
      canPay={session.profile.role === ROLE.ADMIN}
      storedStatus={details.status}
      phase={details.evaluation.phase}
      dueAt={details.evaluation.dueAt}
      graceEndsAt={details.evaluation.graceEndsAt}
      daysLeftInGrace={details.evaluation.daysLeftInGrace}
      plan={details.plan}
      pendingPlan={details.pendingPlan}
      pendingEffectiveAt={details.pendingEffectiveAt}
      trialEndsAt={details.trialEndsAt}
      periodStart={details.periodStart}
      periodEnd={details.periodEnd}
      payments={details.payments}
      duePlan={duePlan}
    />
  );
}
