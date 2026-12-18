import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { BillingBanner } from "@/components/billing/billing-banner";
import { AdminMobileMenuButton } from "@/components/admin/admin-mobile-menu-button";
import { AdminNav } from "@/components/admin/admin-nav";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  fetchSidebarBranches,
  organizationHasBranches,
} from "@/lib/admin/layout-data";
import { requireAdmin } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import { getEnabledFeatures } from "@/lib/features-server";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // `x-pathname` is written by `src/proxy.ts`; layouts do not receive the URL.
  const pathname = (
    (await headers()).get("x-pathname") ?? ""
  ).replace(/\/+$/, "");
  // A billing-blocked admin must be able to open the billing page to pay;
  // every other admin route redirects back here (see `requireAdmin`).
  const isBillingPage = pathname === "/admin/billing";
  const session = await requireAdmin({ allowBillingBlocked: isBillingPage });
  const dict = await getDict();
  const lang = await getLang();
  const cookieStore = await cookies();
  const sidebarCollapsed =
    cookieStore.get("admin-sidebar")?.value === "collapsed";
  const [features, branches] = await Promise.all([
    getEnabledFeatures(session.profile.organization_id, session.profile.role),
    fetchSidebarBranches(session),
  ]);

  const isFirstBranchPage = pathname === "/admin/branches";

  // A self-service organization starts with no branch. Every operational page
  // (products, services, orders, …) assumes a branch exists, so keep the admin
  // on the first-branch form until one is created. `/admin/branches` itself is
  // exempt — that is where the form lives — which also avoids a redirect loop.
  // `/admin/billing` is exempt too so a blocked admin can still pay.
  if (
    session.profile.role === ROLE.ADMIN &&
    branches.length === 0 &&
    pathname.length > 0 &&
    !isFirstBranchPage &&
    !isBillingPage
  ) {
    const hasBranches = await organizationHasBranches(
      session.profile.organization_id
    );
    if (!hasBranches) redirect("/admin/branches?new=1");
  }

  return (
    <DashboardShell
      dict={dict}
      profileName={session.profile.full_name || session.profile.id.slice(0, 8)}
      mobileMenu={<AdminMobileMenuButton label={dict.common.menuLabel} />}
      banner={
        session.profile.role !== ROLE.SUPER_ADMIN ? (
          <BillingBanner
            dict={dict}
            evaluation={session.billing}
            canPay={session.profile.role === ROLE.ADMIN}
          />
        ) : null
      }
      nav={
        <AdminNav
          dict={dict}
          role={session.profile.role}
          features={features}
          branches={branches}
          dir={lang === "ar" ? "rtl" : "ltr"}
          defaultCollapsed={sidebarCollapsed}
        />
      }
    >
      {children}
    </DashboardShell>
  );
}
