import type { Metadata } from "next";

import { requireSuperAdminArea } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getSuperAdminOverview } from "@/super-admin";
import { OrganizationsPanel } from "@/super-admin/components";

export const metadata: Metadata = {
  title: "المؤسسات — دار الغسيل",
};

export default async function OrganizationsPage() {
  const session = await requireSuperAdminArea();
  const [dict, overview] = await Promise.all([
    getDict(),
    getSuperAdminOverview(),
  ]);

  return (
    <OrganizationsPanel
      dict={dict}
      organizations={overview.organizations}
      plans={overview.plans}
      currentOrgId={session.profile.organization_id}
    />
  );
}
