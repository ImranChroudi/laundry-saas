import type { Metadata } from "next";

import { requireSuperAdminArea } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getPlans } from "@/super-admin";
import { PlansPanel } from "@/super-admin/components";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "خطط الاشتراك — دار الغسيل",
};

export default async function PlansPage() {
  await requireSuperAdminArea();
  const [dict, plans] = await Promise.all([getDict(), getPlans()]);

  return <PlansPanel dict={dict} plans={plans} />;
}
