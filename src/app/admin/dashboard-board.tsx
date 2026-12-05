"use client";

import {
  Banknote,
  BarChart3,
  Building2,
  CheckCircle2,
  CheckCheck,
  ChevronRight,
  RefreshCw,
  ReceiptText,
  ShieldCheck,
  ShoppingBag,
  TriangleAlert,
  UserPlus,
  Users,
  Wallet,
  LogIn,
  LogOut,
  Landmark,
  TrendingUp,
  PieChart,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getAdminDashboardAction,
  type AdminDashboardReport,
} from "@/actions/admin-dashboard";
import { canManageUsers, canOperate, type Role } from "@/lib/auth/roles";
import { formatMoney, formatTime } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { cn } from "cn";

function formatCompactIncome(dict: Dict, amount: number): string {
  const abs = Math.abs(amount);
  const unit = dict.orders.currency;
  if (abs >= 1_000_000) {
    return `${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}M ${unit}`;
  }
  if (abs >= 1_000) {
    return `${Math.round(abs / 1_000)}K ${unit}`;
  }
  return `${Math.round(abs)} ${unit}`;
}

type StatDef = {
  key: keyof AdminDashboardReport;
  label: string;
  icon: React.ReactNode;
  accent: string;
  render: (report: AdminDashboardReport) => string;
  showWhen?: (report: AdminDashboardReport) => boolean;
};

export function DashboardBoard({
  dict,
  adminName,
  role,
  features,
}: {
  dict: Dict;
  adminName: string;
  role: Role;
  features: string[];
}) {
  const d = dict.adminDashboard;
  const enabledFeatures = new Set(features);
  const [report, setReport] = useState<AdminDashboardReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    const result = await getAdminDashboardAction();
    if (result.ok) {
      setReport(result.report);
      toast.success(d.refreshSuccess);
    } else {
      toast.error(d.refreshError);
    }
    setRefreshing(false);
  }, [d.refreshSuccess, d.refreshError]);

  useEffect(() => {
    let cancelled = false;
    getAdminDashboardAction().then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setReport(result.report);
      } else {
        toast.error(d.loadError);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [d.loadError]);

  const stats: StatDef[] = [
    {
      key: "todayOrders",
      label: d.todayOrders,
      icon: <ShoppingBag className="size-5" />,
      accent: "bg-primary/10 text-primary",
      render: (r) => String(r.todayOrders ?? 0),
    },
    {
      key: "todayIncom",
      label: d.todayIncom,
      icon: <Banknote className="size-5" />,
      accent: "bg-success/10 text-success",
      render: (r) => formatMoney(dict, r.todayIncom ?? 0),
    },
    {
      key: "todayRevenue",
      label: d.todayRevenue,
      icon: <TrendingUp className="size-5" />,
      accent: "bg-emerald/10 text-emerald",
      render: (r) => formatMoney(dict, r.todayRevenue ?? 0),
    },
    {
      key: "todayExpenses",
      label: d.todayExpenses,
      icon: <ReceiptText className="size-5" />,
      accent: "bg-destructive/10 text-destructive",
      render: (r) => formatMoney(dict, r.todayExpenses ?? 0),
    },
    {
      key: "todayProfile",
      label: d.todayProfile,
      icon: <Wallet className="size-5" />,
      accent: "bg-info/10 text-info",
      render: (r) => formatMoney(dict, r.todayProfile ?? 0),
    },
    {
      key: "completedOrders",
      label: d.completedToday,
      icon: <CheckCircle2 className="size-5" />,
      accent: "bg-info/10 text-info",
      render: (r) => String(r.completedOrders ?? 0),
    },
    {
      key: "newCustomers",
      label: d.newCustomers,
      icon: <UserPlus className="size-5" />,
      accent: "bg-warning/15 text-warning-foreground",
      render: (r) => String(r.newCustomers ?? 0),
    },
    {
      key: "allOrders",
      label: d.allOrders,
      icon: <ReceiptText className="size-5" />,
      accent: "bg-secondary/10 text-secondary",
      render: (r) => String(r.allOrders ?? 0),
    },
    {
      key: "finishedOrders",
      label: d.finishedOrders,
      icon: <CheckCheck className="size-5" />,
      accent: "bg-info/10 text-info",
      render: (r) => String(r.finishedOrders ?? 0),
    },
    {
      key: "oldOrders",
      label: d.oldOrders,
      icon: <TriangleAlert className="size-5" />,
      accent: "bg-warning/15 text-warning-foreground",
      render: (r) => String(r.oldOrders ?? 0),
      showWhen: (r) => (r.oldOrders ?? 0) > 0,
    },
  ];

  const visibleStats = report
    ? stats.filter((s) => !s.showWhen || s.showWhen(report))
    : [];

  const quickLinks = [
    {
      href: "/admin/reports",
      label: dict.common.navReports,
      icon: <BarChart3 className="size-5" />,
      visible: canOperate(role) && enabledFeatures.has("reports"),
    },
    {
      href: "/admin/service-distribution",
      label: dict.reports.serviceDistribution,
      icon: <PieChart className="size-5" />,
      visible: canOperate(role) && enabledFeatures.has("reports"),
    },
    {
      href: "/admin/branches",
      label: dict.common.navBranches,
      icon: <Building2 className="size-5" />,
      visible: canOperate(role),
    },
    {
      href: "/super-admin/organizations",
      label: dict.common.navOrganizations,
      icon: <Landmark className="size-5" />,
      visible: canManageUsers(role),
    },
    {
      href: "/super-admin/users",
      label: dict.common.navUsers,
      icon: <ShieldCheck className="size-5" />,
      visible: canManageUsers(role),
    },
  ].filter((link) => link.visible);

  return (
    <div className="grid gap-6">
      {/* Header */}
      <div className="animate-fade-in-up flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-br from-primary via-primary to-secondary p-5 text-primary-foreground shadow-card">
        <div>
          <h1 className="font-heading text-2xl font-bold">{dict.common.navDashboard}</h1>
          <p className="mt-1 text-sm opacity-80" dir="rl auto">
            {d.greeting.replace("{name}", adminName)}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={refresh}
          disabled={refreshing || loading}
        >
          <RefreshCw className={cn("size-4", refreshing && "animate-spin")} />
          {refreshing ? d.updating : d.refresh}
        </Button>
      </div>

      {/* روابط سريعة */}
      {quickLinks.length > 0 ? (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="group flex items-center justify-between gap-3 rounded-2xl border bg-card p-4 transition-colors hover:bg-muted/50"
            >
              <span className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  {link.icon}
                </span>
                <span className="text-sm font-medium">{link.label}</span>
              </span>
              <ChevronRight className="text-muted-foreground size-4 group-hover:translate-x-0.5" />
            </Link>
          ))}
        </section>
      ) : null}

      {/* أداء اليوم */}
      <section className="grid gap-4">
        <h2 className="font-heading text-lg font-semibold">{d.todayTitle}</h2>
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="flex items-center gap-3 py-4">
                  <Skeleton className="size-12 rounded-xl" />
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-6 w-24" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleStats.map((stat) => (
              <Card key={stat.key}>
                <CardContent className="flex items-center gap-3 py-4">
                  <span
                    className={cn(
                      "grid size-12 shrink-0 place-items-center rounded-xl",
                      stat.accent
                    )}
                  >
                    {stat.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-primary truncate text-lg font-bold tabular-nums">
                      {stat.render(report!)}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {stat.label}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
      

      {/* نظرة عامة */}
      {!loading && report ? (
        <section className="grid gap-4">
          <h2 className="font-heading text-lg font-semibold">{d.overviewTitle}</h2>
          <div className="grid gap-4 grid-cols-2">
            <Card className="animate-fade-in-up bg-gradient-to-br from-primary/8 to-transparent">
              <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-3">
                <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Users className="size-5" />
                </span>
                <CardTitle className="text-muted-foreground text-sm font-medium">
                  {d.totalCustomers}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold tabular-nums">
                  {report.totalCustomers ?? 0}
                </p>
                <p className="text-muted-foreground mt-1 text-xs">{d.customerUnit}</p>
              </CardContent>
            </Card>
            <Card
              className="animate-fade-in-up bg-gradient-to-br from-success/8 to-transparent"
              style={{ animationDelay: "60ms" }}
            >
              <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-3">
                <span className="grid size-10 place-items-center rounded-xl bg-success/10 text-success">
                  <Wallet className="size-5" />
                </span>
                <CardTitle className="text-muted-foreground text-sm font-medium">
                  {d.monthlyIncome}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold tabular-nums" dir="ltr">
                  {formatCompactIncome(dict, report.monthlyIncome ?? 0)}
                </p>
              </CardContent>
            </Card>
          </div>
        </section>
      ) : null}

      {/* الحضور */}
      {!loading && report ? (
        <section className="grid gap-4">
          <AttendanceCard
            dict={dict}
            title={d.attendanceTodayTitle}
            rows={report.todayAttendance ?? []}
          />
          <AttendanceCard
            dict={dict}
            title={d.attendanceYesterdayTitle}
            rows={report.yesterdayAttendance ?? []}
          />
        </section>
      ) : null}
    </div>
  );
}

function AttendanceCard({
  dict,
  title,
  rows,
}: {
  dict: Dict;
  title: string;
  rows: AdminDashboardReport["todayAttendance"];
}) {
  const d = dict.adminDashboard;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <div className="grid place-items-center gap-2 py-10 text-center">
            <LogOut className="text-muted-foreground size-7" />
            <p className="text-muted-foreground text-sm">{d.attendanceNoData}</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{d.attendanceEmployeeColumn}</TableHead>
                  <TableHead>{d.attendanceLoginColumn}</TableHead>
                  <TableHead>{d.attendanceLogoutColumn}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const loginTime = formatTime(dict, row.first_login);
                  const logoutTime = formatTime(dict, row.last_logout);
                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <p className="font-medium">{row.employee?.name ?? "—"}</p>
                        {row.branch?.name ? (
                          <p className="text-muted-foreground text-xs">
                            {row.branch.name}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1.5">
                          <LogIn className="text-emerald-600 size-4" />
                          <span className="tabular-nums text-emerald-700" dir="ltr">
                            {loginTime}
                          </span>
                        </span>
                      </TableCell>
                      <TableCell>
                        {row.last_logout ? (
                          <span className="flex items-center gap-1.5">
                            <LogOut className="text-destructive size-4" />
                            <span className="tabular-nums text-destructive" dir="ltr">
                              {logoutTime}
                            </span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5 text-destructive">
                            <LogOut className="size-4" />
                            ❌ {d.notLeft}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}