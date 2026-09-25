import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ROLE } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";

import { DashboardBoard } from "./dashboard-board";

export const metadata: Metadata = {
  title: "لوحة التحكم — دار الغسيل",
};

export default async function AdminPage() {
  const { profile } = await requireAdmin();
  if (profile.role === ROLE.ACCOUNTANT) redirect("/admin/financial");
  const dict = await getDict();

  return (
    <DashboardBoard
      dict={dict}
      adminName={profile.full_name || dict.common.navDashboard}
    />
  );
}