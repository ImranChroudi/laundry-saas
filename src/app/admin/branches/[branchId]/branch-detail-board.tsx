"use client";

import {
  Banknote,
  ChevronRight,
  ClipboardList,
  Receipt,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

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
import { CounterPanel } from "./counter-panel";
import { EmployeesPanel } from "./employees-panel";
import { ExpensesPanel } from "./expenses-panel";
import { ProductsPanel } from "./products-panel";
import { ProductSalesPanel } from "./product-sales-panel";
import { AccountPanel } from "./account-panel";
import { AttendancePanel } from "./attendance-panel";
import { OrdersPanel } from "./orders-panel";
import { SectionError } from "./section-error";
import { ServicesPanel } from "./services-panel";
import { TabSelect } from "@/components/ui/tab-select";
import type {
  AttendancePunchRow,
  AttendanceRow,
  CashLogRow,
  CashRow,
  CounterRow,
  DetailBranch,
  EmployeeRow,
  ExpenseRow,
  ProductRow,
  ProductSaleRow,
  RecentOrderRow,
  ServiceRow,
} from "./types";

export type BranchSectionErrors = {
  employees: boolean;
  services: boolean;
  expenses: boolean;
  products: boolean;
  cashLog: boolean;
  access: boolean;
  attendance: boolean;
  punches: boolean;
  orders: boolean;
  counter: boolean;
  cash: boolean;
  permissions: boolean;
};

export function BranchDetailBoard({
  dict,
  branch,
  employees,
  services,
  expenses,
  products,
  productSales,
  logs,
  orders,
  todayAttendance,
  yesterdayAttendance,
  punches,
  counter,
  cash,
  canAdjustCash,
  accountHasUser,
  errors,
  enabledFeatures,
}: {
  dict: Dict;
  branch: DetailBranch;
  enabledFeatures: string[];
  employees: EmployeeRow[];
  services: ServiceRow[];
  expenses: ExpenseRow[];
  products: ProductRow[];
  productSales: ProductSaleRow[];
  logs: CashLogRow[];
  orders: RecentOrderRow[];
  todayAttendance: AttendanceRow[];
  yesterdayAttendance: AttendanceRow[];
  punches: AttendancePunchRow[];
  counter: CounterRow | null;
  cash: CashRow | null;
  canAdjustCash: boolean;
  accountHasUser: boolean;
  errors: BranchSectionErrors;
}) {
  const d = dict.branchDetail;
  const productsEnabled = enabledFeatures.includes("products");
  const expensesEnabled = enabledFeatures.includes("expenses");
  const lowStockEnabled = enabledFeatures.includes("low_stock_alerts");

  const [activeTab, setActiveTab] = useState("cash");

  const tabOptions = [
    { value: "cash", label: d.tabCash },
    ...(expensesEnabled
      ? [{ value: "expenses", label: d.tabExpenses }]
      : []),
    ...(productsEnabled
      ? [
          { value: "products", label: d.tabProducts ?? "Products" },
          { value: "productSales", label: "Product Sales" },
        ]
      : []),
    { value: "employees", label: d.tabEmployees },
    { value: "services", label: d.tabServices },
    { value: "orders", label: d.tabOrders },
    { value: "counter", label: d.tabCounters },
    { value: "account", label: d.tabAccount },
    { value: "attendance", label: d.tabAttendance },
  ];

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

  // Render content based on active tab
  const renderTabContent = () => {
    switch (activeTab) {
      case "cash":
        return errors.cashLog ? (
          <SectionError message={d.cashLogError} retryLabel={retryLabel} />
        ) : (
          <CashPanel
            dict={dict}
            branch={branch}
            logs={logs}
            cash={cash}
            canAdjustCash={canAdjustCash}
          />
        );
      case "expenses":
        return errors.expenses ? (
          <SectionError message={d.expensesError} retryLabel={retryLabel} />
        ) : (
          <ExpensesPanel dict={dict} branchId={branch.id} expenses={expenses} />
        );
      case "products":
        return errors.products ? (
          <SectionError message={d.productsError ?? "Products error"} retryLabel={retryLabel} />
        ) : (
          <ProductsPanel
            dict={dict}
            branchId={branch.id}
            products={products}
            lowStockEnabled={lowStockEnabled}
          />
        );
      case "productSales":
        return (
          <ProductSalesPanel dict={dict} sales={productSales} />
        );
      case "employees":
        return errors.employees ? (
          <SectionError message={d.employeesError} retryLabel={retryLabel} />
        ) : (
          <EmployeesPanel
            dict={dict}
            branchId={branch.id}
            employees={employees}
          />
        );
      case "services":
        return errors.services ? (
          <SectionError message={d.servicesError} retryLabel={retryLabel} />
        ) : (
          <ServicesPanel dict={dict} branchId={branch.id} services={services} />
        );
      case "orders":
        return errors.orders ? (
          <SectionError message={d.ordersError} retryLabel={retryLabel} />
        ) : (
          <OrdersPanel dict={dict} orders={orders} />
        );
      case "account":
        return errors.access ? (
          <SectionError message={d.accessError} retryLabel={retryLabel} />
        ) : (
          <AccountPanel
            dict={dict}
            branch={branch}
            hasAccount={accountHasUser}
            canManageAccount={canAdjustCash}
          />
        );
      case "attendance":
        return errors.attendance ? (
          <SectionError message={d.attendanceError} retryLabel={retryLabel} />
        ) : (
          <AttendancePanel
            dict={dict}
            today={todayAttendance}
            yesterday={yesterdayAttendance}
            punches={punches}
            punchesError={errors.punches}
          />
        );
      case "counter":
        return errors.counter ? (
          <SectionError message={dict.counters.countersError} retryLabel={retryLabel} />
        ) : (
          <CounterPanel dict={dict} counter={counter} canManage={canAdjustCash} />
        );
      default:
        return null;
    }
  };

  return (
    <div className="grid gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Link
          href="/admin/branches"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
        >
          <ChevronRight className="size-4 rtl:rotate-180" />
          {d.back}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-xl sm:text-2xl font-bold">{branch.name}</h1>
          {branch.is_deleted ? (
            <Badge variant="destructive">{dict.branches.deleted}</Badge>
          ) : branch.is_active ? (
            <Badge variant="success">{dict.branches.active}</Badge>
          ) : (
            <Badge variant="warning">{dict.branches.inactive}</Badge>
          )}
        </div>
      </div>

      {/* Quick stats - only employees and services */}
      <div className="grid grid-cols-2 gap-3">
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
      </div>

      {/* Tabs as Select Dropdown for Mobile */}
      <div className="w-full sm:hidden mb-4">
        <TabSelect
          value={activeTab}
          onValueChange={setActiveTab}
          tabs={tabOptions}
        />
      </div>

      {/* Desktop Tabs */}
      <div className="hidden sm:block">
        <Tabs defaultValue={activeTab} onValueChange={setActiveTab}>
          <TabsList className="w-full overflow-x-auto sm:w-auto">
            <TabsTrigger value="cash" className="shrink-0">
              {d.tabCash}
            </TabsTrigger>
            {expensesEnabled ? (
              <TabsTrigger value="expenses" className="shrink-0">
                {d.tabExpenses}
              </TabsTrigger>
            ) : null}
            {productsEnabled ? (
              <>
                <TabsTrigger value="products" className="shrink-0">
                  {d.tabProducts ?? "Products"}
                </TabsTrigger>
                <TabsTrigger value="productSales" className="shrink-0">
                  Product Sales
                </TabsTrigger>
              </>
            ) : null}
            <TabsTrigger value="employees" className="shrink-0">
              {d.tabEmployees}
            </TabsTrigger>
            <TabsTrigger value="services" className="shrink-0">
              {d.tabServices}
            </TabsTrigger>
            <TabsTrigger value="orders" className="shrink-0">
              {d.tabOrders}
            </TabsTrigger>
            <TabsTrigger value="counter" className="shrink-0">
              {d.tabCounters}
            </TabsTrigger>
            <TabsTrigger value="account" className="shrink-0">
              {d.tabAccount}
            </TabsTrigger>
            <TabsTrigger value="attendance" className="shrink-0">
              {d.tabAttendance}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Tab Content */}
      {renderTabContent()}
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