import type { Metadata } from "next";

import { requireOperational } from "@/lib/auth/guard";
import { requireFeature } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getAccessibleBranchOptions } from "@/services/branches.service";

import { ReportsPage } from "./reports-page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "التقارير والإحصائيات — دار الغسيل",
};

export default async function AdminReportsPage() {
  const [session, dict] = await Promise.all([
    requireOperational(),
    getDict(),
  ]);
  await requireFeature(session.profile.organization_id, "reports", {
    role: session.profile.role,
  });

  const scope = session.access.branchScope;
  const branches = await getAccessibleBranchOptions(session);

  return (
    <ReportsPage
      dict={dict}
      branches={branches}
      isGlobal={scope.isGlobal}
    />
  );
}