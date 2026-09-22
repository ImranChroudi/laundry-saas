"use client";

import {
  Banknote,
  ChevronRight,
  ClipboardList,
  Mail,
  Phone,
  Receipt,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "cn";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

import { CashPanel } from "./cash-panel";
import { EmployeesPanel } from "./employees-panel";
import { ExpensesPanel } from "./expenses-panel";
import { AccountPanel } from "./account-panel";
import { AttendancePanel } from "./attendance-panel";
import { OrdersPanel } from "./orders-panel";
import { SectionError } from "./section-error";
import { ServicesPanel } from "./services-panel";
import type {
  AttendancePunchRow,
  AttendanceRow,
  CashLogRow,
  DetailBranch,
  EmployeeRow,
  ExpenseRow,
  RecentOrderRow,
  ServiceRow,
} from "./types";

export type BranchSectionErrors = {
  employees: boolean;
  services: boolean;
  expenses: boolean;
  cashLog: boolean;
  access: boolean;
  attendance: boolean;
  punches: boolean;
  orders: boolean;
  permissions: boolean;
};

export function BranchDetailBoard({
  dict,
  branch,
  employees,
  services,
  expenses,
  logs,
  orders,
  todayAttendance,
  yesterdayAttendance,
  punches,
  canAdjustCash,
  accountHasUser,
  errors,
}: {
  dict: Dict;
  branch: DetailBranch;
  employees: EmployeeRow[];
  services: ServiceRow[];
  expenses: ExpenseRow[];
  logs: CashLogRow[];
  orders: RecentOrderRow[];
  todayAttendance: AttendanceRow[];
  yesterdayAttendance: AttendanceRow[];
  punches: AttendancePunchRow[];
  canAdjustCash: boolean;
  accountHasUser: boolean;
  errors: BranchSectionErrors;
}) {
  const d = dict.branchDetail;

  const monthPrefix = useMemo(() => new Date().toISOString().slice(0, 7), []);
  const monthExpenses = expenses.filter((e) =>
    e.created_at.startsWith(monthPrefix)
  );
  const monthTotal = useMemo(
    () => monthExpenses.reduce((sum, e) => sum + Number(e.amount), 0),
    [monthExpenses]
  );
  const liveServices = services.filter((s) => !s.is_deleted).length;

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(dict.branches.dateLocale, {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    [dict.branches.dateLocale]
  );

  const retryLabel = d.retry;

  return (
    <div className="grid gap-6">
      {/* Header */}
      <div>
        <Link
          href="/admin/branches"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
        >
          <ChevronRight className="size-4 rtl:rotate-180" />
          {d.back}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-2xl font-bold">{branch.name}</h1>
          {branch.is_deleted ? (
            <Badge variant="destructive">{dict.branches.deleted}</Badge>
          ) : branch.is_active ? (
            <Badge variant="success">{dict.branches.active}</Badge>
          ) : (
            <Badge variant="warning">{dict.branches.inactive}</Badge>
          )}
        </div>
        <div className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {branch.email ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <Mail className="size-3.5 shrink-0" />
              <span className="min-w-0 truncate" dir="ltr">
                {branch.email}
              </span>
            </span>
          ) : null}
          {branch.phone ? (
            <span className="flex items-center gap-1.5">
              <Phone className="size-3.5 shrink-0" />
              <span dir="ltr">{branch.phone}</span>
            </span>
          ) : null}
        </div>
        <dl className="text-muted-foreground mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center justify-between gap-2 sm:justify-start">
            <dt>{dict.branches.created}:</dt>
            <dd className="tabular-nums" dir="ltr">
              {dateFmt.format(new Date(branch.created_at))}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 sm:justify-start">
            <dt>{d.lastLogin}:</dt>
            <dd className="tabular-nums" dir="ltr">
              {branch.last_login ? dateFmt.format(new Date(branch.last_login)) : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 sm:justify-start">
            <dt>{d.lastLogout}:</dt>
            <dd className="tabular-nums" dir="ltr">
              {branch.last_logout
                ? dateFmt.format(new Date(branch.last_logout))
                : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 sm:justify-start">
            <dt>{d.tabOrders}:</dt>
            <dd className="tabular-nums">{orders.length}</dd>
          </div>
        </dl>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          icon={<Banknote className="size-4" />}
          label={d.cashBalance}
          value={formatMoney(dict, Number(branch.cash_balance))}
          tone="primary"
        />
        <StatCard
          icon={<Users className="size-4" />}
          label={d.tabEmployees}
          value={
            errors.employees ? "—" : String(employees.length)
          }
          tone="info"
          error={errors.employees}
        />
        <StatCard
          icon={<ClipboardList className="size-4" />}
          label={d.tabServices}
          value={
            errors.services ? "—" : String(liveServices)
          }
          tone="success"
          error={errors.services}
        />
        <StatCard
          icon={<Receipt className="size-4" />}
          label={d.amountsSum}
          value={
            errors.expenses ? "—" : formatMoney(dict, monthTotal)
          }
          tone="warning"
          error={errors.expenses}
        />
      </div>

      <Tabs defaultValue="cash">
        <TabsList className="w-full overflow-x-auto sm:w-auto">
          <TabsTrigger value="cash" className="shrink-0">
            {d.tabCash}
          </TabsTrigger>
          <TabsTrigger value="expenses" className="shrink-0">
            {d.tabExpenses}
          </TabsTrigger>
          <TabsTrigger value="employees" className="shrink-0">
            {d.tabEmployees}
          </TabsTrigger>
          <TabsTrigger value="services" className="shrink-0">
            {d.tabServices}
          </TabsTrigger>
          <TabsTrigger value="orders" className="shrink-0">
            {d.tabOrders}
          </TabsTrigger>
          <TabsTrigger value="account" className="shrink-0">
            {d.tabAccount}
          </TabsTrigger>
          <TabsTrigger value="attendance" className="shrink-0">
            {d.tabAttendance}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cash">
          {errors.cashLog ? (
            <SectionError message={d.cashLogError} retryLabel={retryLabel} />
          ) : (
            <CashPanel
              dict={dict}
              branch={branch}
              logs={logs}
              canAdjustCash={canAdjustCash}
            />
          )}
        </TabsContent>
        <TabsContent value="expenses">
          {errors.expenses ? (
            <SectionError message={d.expensesError} retryLabel={retryLabel} />
          ) : (
            <ExpensesPanel dict={dict} branchId={branch.id} expenses={expenses} />
          )}
        </TabsContent>
        <TabsContent value="employees">
          {errors.employees ? (
            <SectionError message={d.employeesError} retryLabel={retryLabel} />
          ) : (
            <EmployeesPanel
              dict={dict}
              branchId={branch.id}
              employees={employees}
            />
          )}
        </TabsContent>
        <TabsContent value="services">
          {errors.services ? (
            <SectionError message={d.servicesError} retryLabel={retryLabel} />
          ) : (
            <ServicesPanel dict={dict} branchId={branch.id} services={services} />
          )}
        </TabsContent>
        <TabsContent value="orders">
          {errors.orders ? (
            <SectionError message={d.ordersError} retryLabel={retryLabel} />
          ) : (
            <OrdersPanel dict={dict} orders={orders} />
          )}
        </TabsContent>
        <TabsContent value="account">
          {errors.access ? (
            <SectionError message={d.accessError} retryLabel={retryLabel} />
          ) : (
            <AccountPanel
              dict={dict}
              branch={branch}
              hasAccount={accountHasUser}
              canManageAccount={canAdjustCash}
            />
          )}
        </TabsContent>
        <TabsContent value="attendance">
          {errors.attendance ? (
            <SectionError message={d.attendanceError} retryLabel={retryLabel} />
          ) : (
            <AttendancePanel
              dict={dict}
              today={todayAttendance}
              yesterday={yesterdayAttendance}
              punches={punches}
              punchesError={errors.punches}
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  tone,
  error,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: "primary" | "success" | "info" | "warning";
  error?: boolean;
}) {
  const tones = {
    primary: "from-primary/10 text-primary",
    success: "from-success/10 text-success",
    info: "from-info/10 text-info",
    warning: "from-warning/15 text-warning-foreground",
  };
  const toneClass = tone ? tones[tone] : tones.primary;
  return (
    <Card className={cn("transition-shadow", error && "opacity-60")}>
      <CardContent className="p-4">
        <div
          className={cn(
            "mb-2 inline-flex size-9 items-center justify-center rounded-xl bg-gradient-to-br to-transparent ring-1 ring-current/5",
            toneClass
          )}
        >
          {icon}
        </div>
        <p className="text-muted-foreground text-xs">{label}</p>
        <p className="mt-0.5 truncate text-xl font-bold tabular-nums" dir="ltr">
          {value}
        </p>
      </CardContent>
    </Card>
  );
}