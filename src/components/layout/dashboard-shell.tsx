import { SignOutButton } from "@/components/auth/sign-out-button";
import type { Dict } from "@/lib/i18n/dictionaries";

/**
 * Shared chrome for the authenticated dashboards (`/admin`, `/super-admin`).
 * The role-specific navigation is passed in by each layout.
 */
export function DashboardShell({
  dict,
  profileName,
  nav,
  mobileMenu,
  banner,
  children,
}: {
  dict: Dict;
  profileName: string;
  nav: React.ReactNode;
  /** Optional header button that opens the mobile navigation. */
  mobileMenu?: React.ReactNode;
  /** Optional alert strip rendered below the header (e.g. grace banner). */
  banner?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 flex items-center justify-between border-b bg-background/80 px-4 py-3 backdrop-blur-md supports-backdrop-filter:backdrop-blur-md">
        
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground hidden text-sm sm:inline">
            {profileName}
          </span>
          <SignOutButton dict={dict} />
        </div>

        <div className="flex items-center gap-2.5">
          {mobileMenu}
          <img src="/logo.png" alt={dict.brand} className="w-[120px]"/>
        </div>
      </header>
      {banner}
      <div className="flex flex-1">
        {nav}
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:pb-6">
          {children}
        </main>
      </div>
    </div>
  );
}
