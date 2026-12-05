import { AdminNav } from "@/components/admin/admin-nav";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireAdmin } from "@/lib/auth/guard";
import { getEnabledFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdmin();
  const dict = await getDict();
  const features = await getEnabledFeatures(
    session.profile.organization_id,
    session.profile.role
  );

  return (
    <DashboardShell
      dict={dict}
      profileName={session.profile.full_name || session.profile.id.slice(0, 8)}
      nav={
        <AdminNav
          dict={dict}
          role={session.profile.role}
          features={features}
        />
      }
    >
      {children}
    </DashboardShell>
  );
}
