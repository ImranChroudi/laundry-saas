"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  CircleDollarSign,
  UserPlus,
  BarChart3,
  Clock4,
  Receipt,
  Wallet,
  TrendingUp,
} from "lucide-react";
import { format } from "date-fns";

import {
  getAttendanceAction,
  getServiceDistributionAction,
  getStatsAction,
  type AttendanceData,
  type ServiceDistribution,
  type StatsData,
  type TimePeriod,
} from "@/actions/reports";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import type { Dict } from "@/lib/i18n/dictionaries";

export function ReportsPage({
  dict,
  branches,
  isGlobal,
}: {
  dict: Dict;
  branches: { id: string; name: string }[];
  isGlobal: boolean;
}) {
  const [period, setPeriod] = useState<TimePeriod>("this_month");
  const [branchId, setBranchId] = useState<string>(
    isGlobal ? "all" : (branches[0]?.id ?? "")
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [appliedStart, setAppliedStart] = useState<string | undefined>();
  const [appliedEnd, setAppliedEnd] = useState<string | undefined>();

  const [stats, setStats] = useState<StatsData | null>(null);
  const [distribution, setDistribution] = useState<ServiceDistribution[]>([]);
  const [attendance, setAttendance] = useState<AttendanceData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const filters = {
      period,
      branchId,
      startDate: appliedStart,
      endDate: appliedEnd,
    };
    Promise.all([
      getStatsAction(filters),
      getServiceDistributionAction(filters),
      getAttendanceAction(filters),
    ]).then(([statsResult, distributionResult, attendanceResult]) => {
      if (cancelled) return;
      if (!statsResult.ok) {
        toast.error(statsResult.error);
        setLoading(false);
        return;
      }
      if (!distributionResult.ok || !attendanceResult.ok) {
        setLoading(false);
        return;
      }
      setStats(statsResult.data);
      setDistribution(distributionResult.data);
      setAttendance(attendanceResult.data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [period, branchId, appliedStart, appliedEnd]);

  function applyCustomRange() {
    if (startDate && endDate && startDate > endDate) {
      toast.error(dict.reports.startAfterEnd);
      return;
    }
    setAppliedStart(startDate || undefined);
    setAppliedEnd(endDate || undefined);
  }

  const statCards = [
    {
      label: dict.reports.totalOrders,
      value: stats?.totalOrders ?? 0,
      icon: BarChart3,
    },
    {
      label: dict.reports.completedOrders,
      value: stats?.completedOrders ?? 0,
      icon: CheckCircle2,
    },
    {
      label: dict.reports.totalIncome,
      value: `${(stats?.totalIncome ?? 0).toLocaleString()} ${dict.reports.currency}`,
      icon: CircleDollarSign,
    },
    {
      label: dict.reports.totalRevenue,
      value: `${(stats?.totalRevenue ?? 0).toLocaleString()} ${dict.reports.currency}`,
      icon: TrendingUp,
    },
    {
      label: dict.reports.totalExpenses,
      value: `${(stats?.totalExpenses ?? 0).toLocaleString()} ${dict.reports.currency}`,
      icon: Receipt,
    },
    {
      label: dict.reports.totalSalaries,
      value: `${(stats?.totalSalaries ?? 0).toLocaleString()} ${dict.reports.currency}`,
      icon: Wallet,
    },
    {
      label: dict.reports.totalProfile,
      value: `${(stats?.totalProfile ?? 0).toLocaleString()} ${dict.reports.currency}`,
      icon: CircleDollarSign,
    },
    {
      label: dict.reports.newCustomers,
      value: stats?.newCustomers ?? 0,
      icon: UserPlus,
    },
  ];

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-semibold">
          {dict.reports.title}
        </h1>
        <p className="text-muted-foreground text-sm">{dict.reports.description}</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>{dict.reports.filters}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{dict.reports.timePeriod}</label>
              <Select
                value={period}
                onValueChange={(v) => setPeriod(v as TimePeriod)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{dict.reports.allTime}</SelectItem>
                  <SelectItem value="today">{dict.reports.today}</SelectItem>
                  <SelectItem value="yesterday">{dict.reports.yesterday}</SelectItem>
                  <SelectItem value="this_week">{dict.reports.thisWeek}</SelectItem>
                  <SelectItem value="this_month">{dict.reports.thisMonth}</SelectItem>
                  <SelectItem value="custom">{dict.reports.customRange}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{dict.reports.branch}</label>
              <Select value={branchId} onValueChange={setBranchId}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {isGlobal ? (
                    <SelectItem value="all">{dict.reports.allBranches}</SelectItem>
                  ) : null}
                  {branches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {period === "custom" ? (
              <>
                <div className="space-y-2">
                  <label className="text-sm font-medium">{dict.reports.startDate}</label>
                  <Input
                    type="date"
                    dir="ltr"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">{dict.reports.endDate}</label>
                  <Input
                    type="date"
                    dir="ltr"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
                <div className="flex items-end sm:col-span-2 lg:col-span-4">
                  <Button type="button" onClick={applyCustomRange}>
                    {dict.reports.applyRange}
                  </Button>
                </div>
              </>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {!branchId ? (
        <EmptyState
          icon={BarChart3}
          title={dict.reports.selectBranch}
          description={dict.reports.noServiceData}
        />
      ) : loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      ) : (
        <>
          {stats ? (
            <section aria-label={dict.reports.mainStats}>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {statCards.map(({ label, value, icon: Icon }) => (
                  <Card key={label} size="sm">
                    <CardContent className="flex items-center gap-3 py-4">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="size-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm text-muted-foreground">{label}</p>
                        <p className="font-heading text-xl font-semibold tabular-nums">
                          {value}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>{dict.reports.serviceDistribution}</CardTitle>
            </CardHeader>
            <CardContent>
              {distribution.length === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title={dict.reports.noServiceData}
                  description={dict.reports.noServiceData}
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{dict.reports.serviceName}</TableHead>
                      <TableHead className="w-28 text-end">
                        {dict.reports.orderCount}
                      </TableHead>
                      <TableHead className="w-1/2">
                        {dict.reports.percentage}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {distribution.map((row) => (
                      <TableRow key={row.service_id}>
                        <TableCell className="font-medium">{row.service_name}</TableCell>
                        <TableCell className="text-end tabular-nums">
                          {row.order_count}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${row.percentage}%` }}
                              />
                            </div>
                            <span className="w-12 text-end text-sm tabular-nums">
                              {row.percentage}%
                            </span>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{dict.reports.attendance}</CardTitle>
            </CardHeader>
            <CardContent>
              {attendance.length === 0 ? (
                <EmptyState
                  icon={Clock4}
                  title={dict.reports.noAttendanceData}
                  description={dict.reports.noAttendanceData}
                />
              ) : (
                <div className="space-y-5">
                  {attendance.map((day) => (
                    <div key={day.date}>
                      <p className="mb-2 text-sm font-medium">{day.date}</p>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{dict.reports.employeeName}</TableHead>
                            <TableHead>{dict.reports.matricule}</TableHead>
                            <TableHead>{dict.reports.firstLogin}</TableHead>
                            <TableHead>{dict.reports.lastLogout}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {day.employees.map((emp) => (
                            <TableRow key={`${day.date}-${emp.id}`}>
                              <TableCell className="font-medium">{emp.name}</TableCell>
                              <TableCell className="tabular-nums">{emp.matricule}</TableCell>
                              <TableCell className="tabular-nums">
                                {formatTime(emp.first_login)}
                              </TableCell>
                              <TableCell className="tabular-nums">
                                {emp.last_logout ? formatTime(emp.last_logout) : "—"}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return format(date, "HH:mm");
}