"use client";

import { Banknote, ChevronRight, ClipboardList, Receipt, Users } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
import { ServicesPanel } from "./services-panel";
import type {
  AttendancePunchRow,
  AttendanceRow,
  CashLogRow,
  DetailBranch,
  EmployeeRow,
  ExpenseRow,
  ServiceRow,
} from "./types";

export function BranchDetailBoard({
  dict,
  branch,
  employees,
  services,
  expenses,
  logs,
  todayAttendance,
  yesterdayAttendance,
  punches,
  canAdjustCash,
  accountHasUser,
  initialError,
}: {
  dict: Dict;
  branch: DetailBranch;
  employees: EmployeeRow[];
  services: ServiceRow[];
  expenses: ExpenseRow[];
  logs: CashLogRow[];
  todayAttendance: AttendanceRow[];
  yesterdayAttendance: AttendanceRow[];
  punches: AttendancePunchRow[];
  canAdjustCash: boolean;
  accountHasUser: boolean;
  initialError: string | null;
}) {
  const monthPrefix = useMemo(() => new Date().toISOString().slice(0, 7), []);
  const monthExpenses = expenses.filter((e) =>
    e.created_at.startsWith(monthPrefix)
  );
  const monthTotal = useMemo(
    () => monthExpenses.reduce((sum, e) => sum + Number(e.amount), 0),
    [monthExpenses]
  );
  const liveServices = services.filter((s) => !s.is_deleted).length;

  return (
    <div className="grid gap-6">
      {/* Header */}
      <div>
        <Link
          href="/admin/branches"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
        >
          <ChevronRight className="size-4" />
          {dict.branchDetail.back}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-xl font-semibold">{branch.name}</h1>
          {branch.is_deleted ? (
            <Badge variant="destructive">{dict.branches.deleted}</Badge>
          ) : branch.is_active ? (
            <Badge variant="default">{dict.branches.active}</Badge>
          ) : (
            <Badge variant="secondary">{dict.branches.inactive}</Badge>
          )}
        </div>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          icon={<Banknote className="size-4" />}
          label={dict.branchDetail.cashBalance}
          value={formatMoney(dict, Number(branch.cash_balance))}
        />
        <StatCard
          icon={<Users className="size-4" />}
          label={dict.branchDetail.tabEmployees}
          value={String(employees.length)}
        />
        <StatCard
          icon={<ClipboardList className="size-4" />}
          label={dict.branchDetail.tabServices}
          value={String(liveServices)}
        />
        <StatCard
          icon={<Receipt className="size-4" />}
          label={dict.branchDetail.amountsSum}
          value={formatMoney(dict, monthTotal)}
        />
      </div>

      <Tabs defaultValue="cash">
        <TabsList className="w-full overflow-x-auto sm:w-auto">
          <TabsTrigger value="cash" className="shrink-0">
            {dict.branchDetail.tabCash}
          </TabsTrigger>
          <TabsTrigger value="expenses" className="shrink-0">
            {dict.branchDetail.tabExpenses}
          </TabsTrigger>
          <TabsTrigger value="employees" className="shrink-0">
            {dict.branchDetail.tabEmployees}
          </TabsTrigger>
          <TabsTrigger value="services" className="shrink-0">
            {dict.branchDetail.tabServices}
          </TabsTrigger>
          <TabsTrigger value="account" className="shrink-0">
            {dict.branchDetail.tabAccount}
          </TabsTrigger>
          <TabsTrigger value="attendance" className="shrink-0">
            {dict.branchDetail.tabAttendance}
          </TabsTrigger>
        </TabsList>

        {initialError ? (
          <p role="alert" className="text-destructive py-8 text-center text-sm">
            {initialError}
          </p>
        ) : (
          <>
            <TabsContent value="cash">
              <CashPanel
                dict={dict}
                branch={branch}
                logs={logs}
                canAdjustCash={canAdjustCash}
              />
            </TabsContent>
            <TabsContent value="expenses">
              <ExpensesPanel dict={dict} branchId={branch.id} expenses={expenses} />
            </TabsContent>
            <TabsContent value="employees">
              <EmployeesPanel
                dict={dict}
                branchId={branch.id}
                employees={employees}
              />
            </TabsContent>
            <TabsContent value="services">
              <ServicesPanel dict={dict} branchId={branch.id} services={services} />
            </TabsContent>
            <TabsContent value="account">
              <AccountPanel
                dict={dict}
                branch={branch}
                hasAccount={accountHasUser}
                canManageAccount={canAdjustCash}
              />
            </TabsContent>
            <TabsContent value="attendance">
              <AttendancePanel
                dict={dict}
                today={todayAttendance}
                yesterday={yesterdayAttendance}
                punches={punches}
              />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
          {icon}
          {label}
        </div>
        <p className="mt-1.5 truncate font-semibold" dir="ltr">
          {value}
        </p>
      </CardContent>
    </Card>
  );
}