"use client";

import {
  BarChart3,
  Building2,
  CreditCard,
  Landmark,
  LayoutDashboard,
  Layers,
  Package,
  Receipt,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "cn";
import type { Dict } from "@/lib/i18n/dictionaries";

const NAV_LINKS = (dict: Dict) => [
  { href: "/super-admin", label: dict.common.navDashboard, icon: LayoutDashboard },
  {
    href: "/super-admin/organizations",
    label: dict.common.navOrganizations,
    icon: Landmark,
  },
  { href: "/super-admin/plans", label: dict.common.navPlans, icon: Layers },
  {
    href: "/super-admin/billing",
    label: dict.common.navBilling,
    icon: CreditCard,
  },
  { href: "/super-admin/users", label: dict.common.navUsers, icon: ShieldCheck },
  { href: "/admin/branches", label: dict.common.navBranches, icon: Building2 },
  { href: "/admin/services", label: dict.common.navServices, icon: Sparkles },
  { href: "/admin/employees", label: dict.common.navEmployees, icon: Users },
  { href: "/admin/products", label: dict.common.navProducts, icon: Package },
  { href: "/admin/expenses", label: dict.common.navExpenses, icon: Receipt },
  { href: "/admin/reports", label: dict.common.navReports, icon: BarChart3 },
];

function isActive(pathname: string, href: string) {
  // Index routes match exactly; nested routes also highlight their parent.
  if (href === "/admin" || href === "/super-admin") return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * Navigation for the `/super-admin` section: global tenant + user management
 * plus links back to the shared operational pages.
 */
export function SuperAdminNav({ dict }: { dict: Dict }) {
  const pathname = usePathname();
  const links = NAV_LINKS(dict);

  return (
    <>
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

      <nav
        aria-label="super-admin"
        className="fixed inset-x-0 bottom-0 z-50 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:hidden"
      >
        <div className="mx-auto flex max-w-lg gap-1 overflow-x-auto p-2">
          {links.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex min-w-[72px] flex-1 shrink-0 flex-col items-center gap-1 rounded-xl px-3 py-2 text-[11px] font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="whitespace-nowrap">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
