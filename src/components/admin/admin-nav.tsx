"use client";

import {
  Banknote,
  BarChart3,
  Building2,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  Hash,
  LayoutDashboard,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Fragment, useEffect, useState } from "react";

import { ADMIN_MENU_EVENT } from "@/components/admin/admin-mobile-menu-button";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "cn";
import { ROLE, canOperate, type Role } from "@/lib/auth/roles";
import {
  BRANCH_TAB_KEYS,
  DEFAULT_BRANCH_TAB,
  isBranchTabKey,
  type BranchTabKey,
} from "@/lib/branch-tabs";
import type { Dict } from "@/lib/i18n/dictionaries";

type NavItem = { href: string; label: string; icon: LucideIcon };
type NavGroup = { label: string | null; items: NavItem[] };
type NavEntry =
  | { kind: "label"; label: string }
  | ({ kind: "item" } & NavItem);

/** Sidebar order mirrors the admin design: dashboard, then grouped sections. */
const NAV_GROUPS = (dict: Dict): NavGroup[] => [
  {
    label: null,
    items: [
      { href: "/admin", label: dict.common.navDashboard, icon: LayoutDashboard },
    ],
  },
  {
    label: dict.common.navGroupOperations,
    items: [
      { href: "/admin/branches", label: dict.common.navBranches, icon: Building2 },
      { href: "/admin/store", label: dict.common.navStore, icon: Store },
    ],
  },
  {
    label: dict.common.navGroupCatalog,
    items: [
      { href: "/admin/services", label: dict.common.navServices, icon: Sparkles },
      { href: "/admin/products", label: dict.common.navProducts, icon: Package },
    ],
  },
  {
    label: dict.common.navGroupTeam,
    items: [
      { href: "/admin/employees", label: dict.common.navEmployees, icon: Users },
    ],
  },
  {
    label: dict.common.navGroupFinance,
    items: [
      { href: "/admin/expenses", label: dict.common.navExpenses, icon: Receipt },
      { href: "/admin/reports", label: dict.common.navReports, icon: BarChart3 },
      {
        href: "/admin/service-distribution",
        label: dict.reports.serviceDistribution,
        icon: PieChart,
      },
    ],
  },
  {
    label: dict.common.navGroupSettings,
    items: [
      {
        href: "/admin/features",
        label: dict.common.navFeatures,
        icon: SlidersHorizontal,
      },
      {
        href: "/admin/billing",
        label: dict.common.navBilling,
        icon: CreditCard,
      },
      {
        href: "/super-admin",
        label: dict.common.navSuperAdmin,
        icon: ShieldCheck,
      },
    ],
  },
];

const BRANCH_TAB_ICONS: Record<BranchTabKey, LucideIcon> = {
  cash: Banknote,
  expenses: Receipt,
  products: Package,
  productSales: ShoppingBag,
  employees: Users,
  services: Sparkles,
  orders: ClipboardList,
  counter: Hash,
  attendance: CalendarCheck,
};

function branchTabLabels(dict: Dict): Record<BranchTabKey, string> {
  return {
    cash: dict.branchDetail.tabCash,
    expenses: dict.branchDetail.tabExpenses,
    products: dict.branchDetail.tabProducts,
    productSales: dict.branchDetail.tabProductSales,
    employees: dict.branchDetail.tabEmployees,
    services: dict.branchDetail.tabServices,
    orders: dict.branchDetail.tabOrders,
    counter: dict.branchDetail.tabCounters,
    attendance: dict.branchDetail.tabAttendance,
  };
}

function isActive(pathname: string, href: string) {
  // Index routes match exactly; nested routes also highlight their parent.
  if (href === "/admin" || href === "/super-admin") return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * Responsive admin navigation:
 *  - Desktop (lg+): vertical sidebar, collapsible to icons only. While a branch
 *    is open, its sections (cash, products, orders, …) are listed below
 *    "Branches".
 *  - Mobile / tablet (< lg): a menu button in the top header opens the same
 *    navigation in a slide-in sheet.
 */
export function AdminNav({
  dict,
  role,
  features,
  branches,
  dir,
  defaultCollapsed = false,
}: {
  dict: Dict;
  role: Role;
  features: string[];
  branches: { id: string; name: string }[];
  dir: "rtl" | "ltr";
  defaultCollapsed?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const enabled = new Set(features);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const open = () => setMobileOpen(true);
    window.addEventListener(ADMIN_MENU_EVENT, open);
    return () => window.removeEventListener(ADMIN_MENU_EVENT, open);
  }, []);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    // Remember the choice for the next visit (read server-side in the layout).
    document.cookie = `admin-sidebar=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  }

  function isLinkVisible(link: NavItem) {
    switch (link.href) {
      case "/admin/branches":
      case "/admin/services":
      case "/admin/employees":
      case "/admin/features":
        return canOperate(role);
      case "/admin/billing":
        return role === ROLE.ADMIN || role === ROLE.ACCOUNTANT;
      case "/admin/store":
        return canOperate(role) && enabled.has("online_store");
      case "/admin/products":
        return canOperate(role) && enabled.has("products");
      case "/admin/expenses":
        return canOperate(role) && enabled.has("expenses");
      case "/admin/reports":
        return canOperate(role) && enabled.has("reports");
      case "/admin/service-distribution":
        return canOperate(role) && enabled.has("reports");
      case "/super-admin":
        return role === ROLE.SUPER_ADMIN;
      default:
        return (
          role === ROLE.SUPER_ADMIN ||
          role === ROLE.ADMIN ||
          role === ROLE.ACCOUNTANT
        );
    }
  }

  const groups = NAV_GROUPS(dict)
    .map((group) => ({ ...group, items: group.items.filter(isLinkVisible) }))
    .filter((group) => group.items.length > 0);
  // Flatten groups so the menu renders as one list with section headers between.
  const entries: NavEntry[] = groups.flatMap((group) => [
    ...(group.label ? [{ kind: "label" as const, label: group.label }] : []),
    ...group.items.map((item) => ({ kind: "item" as const, ...item })),
  ]);

  // `/admin/branches/<id>` (but not the list, not deeper routes).
  const branchMatch = pathname.match(/^\/admin\/branches\/([^/]+)$/);
  const currentBranchId = branchMatch?.[1] ?? null;
  // Outside a branch page, the sections target the first accessible branch so
  // attendance and the other tabs stay one click away from anywhere in admin.
  const selectedBranchId = currentBranchId ?? branches[0]?.id ?? null;
  const onBranchPage = Boolean(currentBranchId);
  const requestedTab = searchParams.get("tab");
  const activeBranchTab: BranchTabKey = isBranchTabKey(requestedTab)
    ? requestedTab
    : DEFAULT_BRANCH_TAB;

  const branchTabs = BRANCH_TAB_KEYS.filter((key) => {
    if (key === "expenses") return enabled.has("expenses");
    if (key === "products" || key === "productSales") {
      return enabled.has("products");
    }
    return true;
  });
  const tabLabels = branchTabLabels(dict);
  const branchesVisible = groups.some((group) =>
    group.items.some((item) => item.href === "/admin/branches")
  );

  function renderMenu({
    collapsed: isCollapsed,
    onNavigate,
  }: {
    collapsed: boolean;
    onNavigate?: () => void;
  }) {
    return (
      <>
        {entries.map((entry) => {
          if (entry.kind === "label") {
            return isCollapsed ? (
              <div key={`label-${entry.label}`} className="my-2 border-t" />
            ) : (
              <p
                key={`label-${entry.label}`}
                className="text-muted-foreground mt-4 mb-1 px-3 text-[11px] font-medium tracking-wide uppercase"
              >
                {entry.label}
              </p>
            );
          }
          const { href, label, icon: Icon } = entry;
          const active = isActive(pathname, href);
          return (
            <Fragment key={href}>
              <Link
                href={href}
                onClick={onNavigate}
                title={isCollapsed ? label : undefined}
                aria-label={isCollapsed ? label : undefined}
                className={cn(
                  "relative mb-1 flex items-center rounded-xl text-sm font-medium transition-all",
                  isCollapsed
                    ? "mx-auto size-10 justify-center"
                    : "gap-2.5 px-3 py-2.5",
                  active
                    ? "bg-primary/8 text-primary ring-1 ring-primary/10"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <Icon className="size-4 shrink-0" />
                {!isCollapsed ? label : null}
                {active ? (
                  <span
                    className={cn(
                      "bg-primary absolute h-5 w-1",
                      isCollapsed
                        ? "-start-0.5 h-4 rounded-e-full"
                        : "end-0 rounded-s-full"
                    )}
                  />
                ) : null}
              </Link>

              {href === "/admin/branches" &&
              branchesVisible &&
              selectedBranchId ? (
                <div
                  role="group"
                  aria-label={dict.branchDetail.sections}
                  className="mb-2 space-y-1"
                >
                  {branches.length > 1 && !isCollapsed ? (
                    <select
                      value={selectedBranchId}
                      onChange={(event) => {
                        const nextBranchId = event.target.value;
                        router.push(
                          `/admin/branches/${nextBranchId}?tab=${activeBranchTab}`
                        );
                        onNavigate?.();
                      }}
                      aria-label={dict.catalog.chooseBranch}
                      className="bg-background text-foreground focus-visible:ring-ring mb-1.5 w-full cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {branches.map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                    </select>
                  ) : null}

                  {branchTabs.map((key) => {
                    const TabIcon = BRANCH_TAB_ICONS[key];
                    const tabActive =
                      onBranchPage && activeBranchTab === key;
                    return (
                      <Link
                        key={key}
                        href={`/admin/branches/${selectedBranchId}?tab=${key}`}
                        replace
                        scroll={false}
                        prefetch={false}
                        onClick={onNavigate}
                        aria-current={tabActive ? "page" : undefined}
                        title={isCollapsed ? tabLabels[key] : undefined}
                        aria-label={
                          isCollapsed ? tabLabels[key] : undefined
                        }
                        className={cn(
                          "relative flex items-center rounded-xl text-sm font-medium transition-all",
                          isCollapsed
                            ? "mx-auto size-10 justify-center"
                            : "gap-2.5 px-3 py-2.5",
                          tabActive
                            ? "bg-primary/8 text-primary ring-1 ring-primary/10"
                            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                        )}
                      >
                        <TabIcon className="size-4 shrink-0" />
                        {!isCollapsed ? (
                          <span className="truncate">
                            {tabLabels[key]}
                          </span>
                        ) : null}
                        {tabActive ? (
                          <span
                            className={cn(
                              "bg-primary absolute h-5 w-1",
                              isCollapsed
                                ? "-start-0.5 h-4 rounded-e-full"
                                : "end-0 rounded-s-full"
                            )}
                          />
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </Fragment>
          );
        })}
      </>
    );
  }

  return (
    <>
      {/* Desktop sidebar (lg+) */}
      <aside
        className={cn(
          "hidden shrink-0 border-e bg-card lg:sticky lg:top-[57px] lg:block lg:max-h-[calc(100dvh-57px)] lg:overflow-y-auto",
          collapsed ? "w-[4.5rem] p-2" : "w-56 p-3"
        )}
      >
        <div
          className={cn(
            "mb-2 flex items-center",
            collapsed ? "justify-center" : "justify-between"
          )}
        >
          {!collapsed ? (
            <span className="text-muted-foreground px-3 text-[11px] font-medium uppercase tracking-wide">
              {dict.common.menuLabel}
            </span>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-foreground shrink-0"
            aria-label={
              collapsed
                ? dict.common.expandSidebar
                : dict.common.collapseSidebar
            }
            aria-expanded={!collapsed}
            title={
              collapsed
                ? dict.common.expandSidebar
                : dict.common.collapseSidebar
            }
            onClick={toggleCollapsed}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </Button>
        </div>

        {renderMenu({ collapsed })}
      </aside>

      {/* Mobile / tablet (< lg): slide-in menu opened from the header button */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side={dir === "rtl" ? "right" : "left"}
          className="w-72 gap-0 p-0"
        >
          <SheetHeader className="border-b pe-12">
            <SheetTitle>{dict.common.menuLabel}</SheetTitle>
            <SheetDescription className="sr-only">
              {dict.common.menuLabel}
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-1 overflow-y-auto p-3">
            {renderMenu({
              collapsed: false,
              onNavigate: () => setMobileOpen(false),
            })}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
