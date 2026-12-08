"use client";

import {
  Building2,
  LayoutDashboard,
  Loader2,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ShoppingBag,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";

import { useSignOut } from "@/components/auth/use-sign-out";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import type { Dict } from "@/lib/i18n/dictionaries";

const NAV_ITEMS = [
  { href: "/branch", icon: LayoutDashboard, key: "dashboard" },
  { href: "/branch/orders", icon: ShoppingBag, key: "orders" },
  { href: "/branch/customers", icon: Users, key: "customers" },
  { href: "/branch/products", icon: Package, key: "products" },
] as const;

function getLabel(dict: Dict, key: (typeof NAV_ITEMS)[number]["key"]) {
  if (key === "dashboard") return dict.common.navDashboard;
  if (key === "orders") return dict.branchHome.navOrders;
  if (key === "products") return dict.branchHome.navProducts;
  return dict.branchHome.navCustomers;
}

function isActiveEndpoint(pathname: string, href: string) {
  return href === "/branch"
    ? pathname === "/branch"
    : pathname.startsWith(href);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function BranchNav({
  dict,
  branchName,
  userName,
  userEmail,
  features,
  defaultCollapsed = false,
}: {
  dict: Dict;
  branchName: string | null;
  userName: string;
  userEmail: string;
  features: string[];
  defaultCollapsed?: boolean;
}) {
  const pathname = usePathname();
  const enabled = new Set(features);
  const items = NAV_ITEMS.filter((item) => {
    if (item.key === "products") return enabled.has("products");
    if (item.key === "customers") return enabled.has("customers");
    return true;
  });
  const signOutUser = useSignOut(dict.common.signOutError);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const d = dict.branchHome;

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    // Remember the choice for the next visit (read server-side in layout).
    document.cookie = `branch-sidebar=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <>
      {/* Mobile / tablet top bar (< lg) */}
      <header className="bg-background/85 sticky top-0 z-40 flex items-center justify-between gap-3 border-b px-4 py-2.5 backdrop-blur-md supports-backdrop-filter:backdrop-blur-md lg:hidden">
        <Link href="/branch" className="flex min-w-0 items-center gap-2">
          <img src="/logo.png" alt={dict.brand} className="size-8 rounded-xl" />
          <span className="font-heading text-base font-bold">{dict.brand}</span>
          {branchName ? (
            <Badge variant="secondary" className="hidden max-w-32 truncate sm:inline-flex">
              {branchName}
            </Badge>
          ) : null}
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={d.logout}
          disabled={pending}
          onClick={() => setLogoutOpen(true)}
        >
          <LogOut className="size-4" />
        </Button>
      </header>

      {/* Mobile / tablet bottom tabs (< lg) */}
      <nav
        aria-label={d.menuLabel}
        className="bg-background/95 supports-backdrop-filter:bg-background/80 fixed inset-x-0 bottom-0 z-50 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex w-full max-w-lg gap-1 p-2">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = isActiveEndpoint(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex flex-1 flex-col items-center gap-1 rounded-xl px-3 py-2 text-[11px] font-medium transition-colors",
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-5" />
                <span>{getLabel(dict, item.key)}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Desktop sidebar (lg+), placed on the start/left via the layout order */}
      <aside
        className={cn(
          "bg-card/70 sticky top-0 hidden h-dvh shrink-0 self-start flex-col border-e transition-[width] duration-200 lg:flex",
          collapsed ? "w-[4.75rem] items-center p-2.5" : "w-64 p-4"
        )}
      >
        <div
          className={cn(
            "flex w-full items-center",
            collapsed ? "flex-col gap-2" : "justify-between gap-2"
          )}
        >
          <Link
            href="/branch"
            title={dict.brand}
            className="flex min-w-0 items-center gap-2 px-1"
          >
            <img
              src="/logo.png"
              alt={dict.brand}
              className={cn(
                "rounded-xl shadow-sm",
                collapsed ? "size-9" : "size-9"
              )}
            />
            {!collapsed ? (
              <span className="font-heading truncate text-lg font-bold">
                {dict.brand}
              </span>
            ) : null}
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-foreground shrink-0"
            aria-label={collapsed ? d.expandSidebar : d.collapseSidebar}
            aria-expanded={!collapsed}
            title={collapsed ? d.expandSidebar : d.collapseSidebar}
            onClick={toggleCollapsed}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </Button>
        </div>

        {collapsed ? (
          <div
            className="bg-background/70 mt-4 grid size-10 place-items-center rounded-xl border"
            title={`${d.branchLabel}: ${branchName ?? "—"}`}
          >
            <Building2 className="text-muted-foreground size-4" />
            <span className="sr-only">
              {d.branchLabel}: {branchName ?? "—"}
            </span>
          </div>
        ) : (
          <div className="bg-background/70 mt-5 rounded-xl border p-3">
            <p className="text-muted-foreground text-[11px] font-medium uppercase tracking-wide">
              {d.branchLabel}
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold">
              {branchName ?? "—"}
            </p>
          </div>
        )}

        {!collapsed ? (
          <p className="text-muted-foreground mt-6 px-1 text-[11px] font-medium uppercase tracking-wide">
            {d.menuLabel}
          </p>
        ) : (
          <span className="sr-only">{d.menuLabel}</span>
        )}
        <nav
          className={cn(
            "flex flex-1 flex-col gap-1",
            collapsed ? "mt-4 w-full items-center" : "mt-2"
          )}
        >
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = isActiveEndpoint(pathname, item.href);
            const label = getLabel(dict, item.key);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                aria-label={collapsed ? label : undefined}
                title={collapsed ? label : undefined}
                className={cn(
                  "relative flex items-center rounded-xl text-sm font-medium transition-all",
                  collapsed
                    ? "size-10 justify-center"
                    : "gap-2.5 px-3 py-2.5",
                  isActive
                    ? "bg-primary/8 text-primary ring-primary/10 ring-1"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <Icon className="size-4 shrink-0" />
                {!collapsed ? <span>{label}</span> : null}
                {!collapsed && isActive ? (
                  <span className="bg-primary absolute end-0 h-5 w-1 rounded-s-full" />
                ) : null}
                {collapsed && isActive ? (
                  <span className="bg-primary absolute -start-0.5 h-4 w-1 rounded-e-full" />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div
          className={cn(
            "w-full border-t pt-3",
            collapsed ? "flex flex-col items-center gap-2" : ""
          )}
        >
          <div
            className={cn(
              "flex items-center gap-2.5",
              collapsed ? "justify-center px-0" : "mb-2 px-1"
            )}
            title={collapsed ? userName || userEmail : undefined}
          >
            <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold">
              {initials(userName || userEmail)}
            </span>
            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {userName || userEmail}
                </p>
                {userEmail ? (
                  <p
                    dir="ltr"
                    className="text-muted-foreground truncate text-xs text-start"
                  >
                    {userEmail}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            className={cn(
              "text-muted-foreground hover:text-foreground",
              collapsed ? "size-10" : "w-full justify-start"
            )}
            aria-label={collapsed ? dict.common.signOut : undefined}
            title={collapsed ? dict.common.signOut : undefined}
            disabled={pending}
            onClick={() => setLogoutOpen(true)}
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <LogOut className="size-4" />
            )}
            {!collapsed ? <span>{dict.common.signOut}</span> : null}
          </Button>
        </div>
      </aside>

      <AlertDialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{d.logoutTitle}</AlertDialogTitle>
            <AlertDialogDescription>{d.logoutDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{d.cancel}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  await signOutUser();
                })
              }
            >
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                d.confirm
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
