"use client";

import {
  LayoutDashboard,
  Loader2,
  LogOut,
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
  { href: "/branch/products", icon: ShoppingBag, key: "products" },
  { href: "/branch/customers", icon: Users, key: "customers" },
] as const;

function getLabel(dict: Dict, key: (typeof NAV_ITEMS)[number]["key"]) {
  if (key === "dashboard") return dict.common.navDashboard;
  if (key === "orders") return dict.branchHome.navOrders;
  if (key === "products") return "Products";
  return dict.branchHome.navCustomers;
}

function isActiveEndpoint(pathname: string, href: string) {
  return href === "/branch"
    ? pathname === "/branch"
    : pathname.startsWith(href);
}

export function BranchNav({
  dict,
  branchName,
  features,
}: {
  dict: Dict;
  branchName: string | null;
  features: string[];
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

  const signOut = (
    <Button
      type="button"
      variant="ghost"
      disabled={pending}
      onClick={() => setLogoutOpen(true)}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
      <span>{dict.common.signOut}</span>
    </Button>
  );

  return (
    <>
      {/* Mobile / tablet top bar (< lg) */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b bg-background/80 px-4 py-2.5 backdrop-blur-md supports-backdrop-filter:backdrop-blur-md lg:hidden">
        <Link href="/branch" className="flex items-center gap-2">
          <img src="/logo.png" alt={dict.brand} className="size-8 rounded-xl" />
          <span className="font-heading text-base font-bold">{dict.brand}</span>
          {branchName ? (
            <Badge variant="secondary" className="hidden sm:inline-flex">
              {branchName}
            </Badge>
          ) : null}
        </Link>
        {signOut}
      </header>

      {/* Mobile / tablet bottom tabs (< lg) */}
      <nav
        aria-label={dict.common.navDashboard}
        className="fixed inset-x-0 bottom-0 z-50 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-backdrop-filter:bg-background/80 lg:hidden"
      >
        <div className="mx-auto flex w-full max-w-lg gap-1 p-2">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = isActiveEndpoint(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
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
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 self-start flex-col border-e bg-card/70 p-4 lg:flex">
        <Link href="/branch" className="flex items-center gap-2">
          <img src="/logo.png" alt={dict.brand} className="size-9 rounded-xl shadow-sm" />
          <span className="font-heading text-lg font-bold">{dict.brand}</span>
        </Link>

        {branchName ? (
          <span className="mt-5">
            <Badge variant="secondary">{branchName}</Badge>
          </span>
        ) : null}

        <nav className="mt-6 flex flex-1 flex-col gap-1">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = isActiveEndpoint(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                  isActive
                    ? "bg-primary/8 text-primary ring-1 ring-primary/10"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                <span>{getLabel(dict, item.key)}</span>
                {isActive ? (
                  <span className="bg-primary absolute end-0 h-5 w-1 rounded-s-full" />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t pt-3">{signOut}</div>
      </aside>

      <AlertDialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dict.branchHome.logoutTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {dict.branchHome.logoutDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {dict.branchHome.cancel}
            </AlertDialogCancel>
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
                dict.branchHome.confirm
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}