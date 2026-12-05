import type { Metadata } from "next";

import { requireAdmin } from "@/lib/auth/guard";
import { getEnabledFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";

import { DashboardBoard } from "./dashboard-board";

export const metadata: Metadata = {
  title: "لوحة التحكم — دار الغسيل",
};

export default async function AdminPage() {
  const { profile } = await requireAdmin();
  const dict = await getDict();
  const features = await getEnabledFeatures(
    profile.organization_id,
    profile.role
  );

  return (
    <DashboardBoard
      dict={dict}
      adminName={profile.full_name || dict.common.navDashboard}
      role={profile.role}
      features={features}
    />
  );
}
