import { AdminNav } from "@/components/admin/admin-nav";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { requireAdmin } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { ShoppingBag } from "lucide-react";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireAdmin();
  const dict = await getDict();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 flex items-center justify-between border-b bg-background/80 px-4 py-3 backdrop-blur-md supports-backdrop-filter:backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-primary to-secondary text-primary-foreground">
            <ShoppingBag className="size-4" />
          </span>
          <span className="font-heading text-lg font-semibold">{dict.brand}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground hidden text-sm sm:inline">
            {profile.full_name || profile.id.slice(0, 8)}
          </span>
          <SignOutButton label={dict.common.signOut} />
        </div>
      </header>
      <div className="flex flex-1">
        <AdminNav dict={dict} />
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:pb-6">
          {children}
        </main>
      </div>
    </div>
  );
}