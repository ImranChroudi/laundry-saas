import { cookies } from "next/headers";

import { AdminMobileMenuButton } from "@/components/admin/admin-mobile-menu-button";
import { AdminNav } from "@/components/admin/admin-nav";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireAdmin } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import { getEnabledFeatures } from "@/lib/features-server";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdmin();
  const dict = await getDict();
  const lang = await getLang();
  const cookieStore = await cookies();
  const sidebarCollapsed =
    cookieStore.get("admin-sidebar")?.value === "collapsed";
  const features = await getEnabledFeatures(
    session.profile.organization_id,
    session.profile.role
  );

  // Branches the signed-in admin can operate on, used by the sidebar to keep
  // the branch sections (attendance, cash, orders, …) one click away.
  const supabase = await createClient();
  const branchQuery = supabase
    .from("branches")
    .select("id, name")
    .is("deleted_at", null)
    .order("name");

  let branches: { id: string; name: string }[] = [];
  if (session.profile.role === ROLE.SUPER_ADMIN) {
    const { data } = await branchQuery;
    branches = data ?? [];
  } else {
    const branchIds = session.access.branchScope.branchIds;
    if (branchIds.length > 0) {
      const { data } = await branchQuery.in("id", branchIds);
      branches = data ?? [];
    }
  }

  return (
    <DashboardShell
      dict={dict}
      profileName={session.profile.full_name || session.profile.id.slice(0, 8)}
      mobileMenu={<AdminMobileMenuButton label={dict.common.menuLabel} />}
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
