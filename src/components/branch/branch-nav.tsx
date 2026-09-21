"use client";

import { LayoutDashboard, LogOut, ShoppingBag, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { Loader2 } from "lucide-react";

import { signOutAction } from "@/actions/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import type { Dict } from "@/lib/i18n/dictionaries";

const NAV_ITEMS = [
  { href: "/branch", icon: LayoutDashboard, key: "dashboard" },
  { href: "/branch/orders", icon: ShoppingBag, key: "orders" },
  { href: "/branch/customers", icon: Users, key: "customers" },
] as const;

export function BranchNav({
  dict,
  branchName,
}: {
  dict: Dict;
  branchName: string | null;
}) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md supports-backdrop-filter:backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/branch"
            className="font-heading flex items-center gap-2 text-base font-bold"
          >
            <span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-primary to-secondary text-primary-foreground">
              <ShoppingBag className="size-4" />
            </span>
            <span className="hidden sm:inline">{dict.brand}</span>
          </Link>
          {branchName ? (
            <Badge variant="secondary" className="hidden md:inline-flex">
              {branchName}
            </Badge>
          ) : null}
        </div>

        <nav className="flex items-center gap-1 rounded-full bg-muted/70 p-1">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/branch"
                ? pathname === "/branch"
                : pathname.startsWith(item.href);
            const label =
              item.key === "dashboard"
                ? dict.common.navDashboard
                : item.key === "orders"
                  ? dict.branchHome.navOrders
                  : dict.branchHome.navCustomers;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-all",
                  isActive
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => startTransition(() => signOutAction())}
        >
          {pending ? <Loader2 className="animate-spin" /> : <LogOut />}
          <span className="hidden sm:inline">{dict.common.signOut}</span>
        </Button>
      </div>
    </header>
  );
}