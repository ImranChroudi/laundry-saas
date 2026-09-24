import { AdminNav } from "@/components/admin/admin-nav";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { requireAdmin } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/roles";
import { getDict } from "@/lib/i18n/get-dictionary";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdmin();
  const dict = await getDict();

  const showReports = hasPermission(
    session.profile,
    session.access.permissions,
    "reports.view"
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 flex items-center justify-between border-b bg-background/80 px-4 py-3 backdrop-blur-md supports-backdrop-filter:backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <img src="/logo.png" alt={dict.brand} className="size-8 rounded-xl" />
          <span className="font-heading text-lg font-semibold">{dict.brand}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground hidden text-sm sm:inline">
            {session.profile.full_name || session.profile.id.slice(0, 8)}
          </span>
          <SignOutButton dict={dict} />
        </div>
      </header>
      <div className="flex flex-1">
        <AdminNav dict={dict} showReports={showReports} />
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:pb-6">
          {children}
        </main>
      </div>
    </div>
  );
}