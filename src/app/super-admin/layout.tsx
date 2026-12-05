import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireSuperAdminArea } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { SuperAdminNav } from "@/super-admin/components/super-admin-nav";

export default async function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSuperAdminArea();
  const dict = await getDict();

  return (
    <DashboardShell
      dict={dict}
      profileName={session.profile.full_name || session.profile.id.slice(0, 8)}
      nav={<SuperAdminNav dict={dict} />}
    >
      {children}
    </DashboardShell>
  );
}
