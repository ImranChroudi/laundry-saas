import type { Metadata } from "next";

import { requireSuperAdminArea } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getSuperAdminBillingData } from "@/super-admin";

import { BillingAdminPanel } from "@/super-admin/components";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "الفواتير والاشتراكات — دار الغسيل",
};

export default async function SuperAdminBillingPage() {
  await requireSuperAdminArea();
  const [dict, data] = await Promise.all([
    getDict(),
    getSuperAdminBillingData(),
  ]);

  return <BillingAdminPanel dict={dict} data={data} />;
}
