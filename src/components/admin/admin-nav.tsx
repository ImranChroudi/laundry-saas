"use client";

import { BarChart3, Building2, LayoutDashboard, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "cn";
import type { Dict } from "@/lib/i18n/dictionaries";

const NAV_LINKS = (dict: Dict) => [
  { href: "/admin", label: dict.common.navDashboard, icon: LayoutDashboard },
  { href: "/admin/branches", label: dict.common.navBranches, icon: Building2 },
  { href: "/admin/admins", label: dict.common.navAdmins, icon: ShieldCheck },
  { href: "/admin/reports", label: dict.common.navReports, icon: BarChart3 },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * Responsive admin navigation:
 *  - Desktop (lg+): vertical sidebar.
 *  - Mobile / tablet (< lg): fixed bottom bar with icon buttons.
 * Renders both; each is hidden via breakpoint utilities.
 */
export function AdminNav({
  dict,
  showReports = true,
}: {
  dict: Dict;
  showReports?: boolean;
}) {
  const pathname = usePathname();
  const links = NAV_LINKS(dict).filter((link) =>
    link.href === "/admin/reports" ? showReports : true
  );

  return (
    <>
      {/* Desktop sidebar (lg+) */}
      <aside className="hidden w-56 shrink-0 border-e bg-card p-3 lg:block">
        {links.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "relative mb-1 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                active
                  ? "bg-primary/8 text-primary ring-1 ring-primary/10"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              )}
            >
              <Icon className="size-4" />
              {label}
              {active ? (
                <span className="bg-primary absolute end-0 h-5 w-1 rounded-s-full" />
              ) : null}
            </Link>
          );
        })}
      </aside>

      {/* Mobile / tablet bottom bar (< lg) */}
      <nav
        aria-label="admin"
        className="fixed inset-x-0 bottom-0 z-50 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1 p-2">
          {links.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl px-3 py-2 text-[11px] font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}