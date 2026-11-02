"use server";

import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import { requireOperational } from "@/lib/auth/guard";
import type { BranchScope } from "@/lib/auth/roles";

export type TimePeriod =
  | "all"
  | "today"
  | "yesterday"
  | "this_week"
  | "this_month"
  | "custom";

export type ReportFilters = {
  period: TimePeriod;
  branchId?: string;
  startDate?: string;
  endDate?: string;
};

export type StatsData = {
  totalOrders: number;
  completedOrders: number;
  incompleteOrders: number;
  totalIncome: number;
  totalRevenue: number;
  totalExpenses: number;
  totalSalaries: number;
  totalProfile: number;
  newCustomers: number;
};

export type ServiceDistribution = {
  service_id: string;
  service_name: string;
  order_count: number;
  percentage: number;
};

export type AttendanceData = {
  date: string;
  employees: {
    id: string;
    name: string;
    matricule: string;
    first_login: string;
    last_logout: string | null;
  }[];
};

async function getReportsScope(): Promise<BranchScope> {
  const session = await requireOperational();
  return session.access.branchScope;
}

type BranchTarget =
  | { all: true }
  | { all: false; branchId: string };

function resolveBranchTarget(
  scope: BranchScope,
  requested: string | undefined
): BranchTarget | null {
  if (scope.isGlobal) {
    if (!requested || requested === "all") return { all: true };
    return { all: false, branchId: requested };
  }
  if (!requested || !scope.branchIds.includes(requested)) return null;
  return { all: false, branchId: requested };
}

function getDateRange(period: TimePeriod, startDate?: string, endDate?: string): { from: string; to: string } {
  const now = new Date();
  const today = now.toISOString().split("T")[0];

  switch (period) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const ys = y.toISOString().split("T")[0];
      return { from: ys, to: ys };
    }
    case "this_week": {
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - now.getDay());
      const ws = weekStart.toISOString().split("T")[0];
      return { from: ws, to: today };
    }
    case "this_month": {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const ms = monthStart.toISOString().split("T")[0];
      return { from: ms, to: today };
    }
    case "custom":
      return { from: startDate || today, to: endDate || today };
    case "all":
    default:
      return { from: "2020-01-01", to: today };
  }
}

export async function getStatsAction(
  filters: ReportFilters
): Promise<{ ok: true; data: StatsData } | { ok: false; error: string }> {
  const dict = await getDict();
  const scope = await getReportsScope();
  const target = resolveBranchTarget(scope, filters.branchId);
  if (!target) return { ok: false, error: dict.reports.notAuthorized };

  const supabase = await createClient();
  const { from, to } = getDateRange(filters.period, filters.startDate, filters.endDate);

  let ordersQuery = supabase
    .from("orders")
    .select("id, total_price, status", { count: "exact" })
    .gte("created_at", `${from}T00:00:00Z`)
    .lte("created_at", `${to}T23:59:59Z`);
  if (!target.all) ordersQuery = ordersQuery.eq("branch_id", target.branchId);

  let IncompleteOrdersQuery = supabase
    .from("orders")
    .select("id, total_price, status", { count: "exact" })
    .gte("created_at", `${from}T00:00:00Z`)
    .lte("created_at", `${to}T23:59:59Z`);
  if (!target.all) ordersQuery = ordersQuery.eq("branch_id", target.branchId)
  .in("status", ["pending" , "ready"]);

  const { count: totalOrders } = await ordersQuery;

  const { count: completedOrders } = await ordersQuery.eq("status", "completed");

  const { count: incompleteOrders } = await IncompleteOrdersQuery;

  console.log("incompleteOrders" , incompleteOrders)

  let paidQuery = supabase
    .from("orders")
    .select("total_price")
    .eq("paid", true)
    .gte("created_at", `${from}T00:00:00Z`)
    .lte("created_at", `${to}T23:59:59Z`);
  if (!target.all) paidQuery = paidQuery.eq("branch_id", target.branchId);

  const { data: paidOrders } = await paidQuery;

  const totalIncome = paidOrders?.reduce((sum, o) => sum + Number(o.total_price), 0) || 0;

  // Product sales
  let productSalesQuery = supabase
    .from("product_sales")
    .select("total_price")
    .gte("created_at", `${from}T00:00:00Z`)
    .lte("created_at", `${to}T23:59:59Z`);
  if (!target.all) productSalesQuery = productSalesQuery.eq("branch_id", target.branchId);
  const { data: productSales } = await productSalesQuery;
  const productSalesTotal = productSales?.reduce((sum, s) => sum + Number(s.total_price), 0) || 0;
  const productSalesCount = productSales?.length || 0;
  const totalOrdersWithProducts = (totalOrders || 0) + productSalesCount;

  let revenueQuery = supabase
    .from("orders")
    .select("total_price")
    .gte("created_at", `${from}T00:00:00Z`)
    .lte("created_at", `${to}T23:59:59Z`);
  if (!target.all) revenueQuery = revenueQuery.eq("branch_id", target.branchId);

  const { data: revenueOrders } = await revenueQuery;

  const totalRevenue =
    (revenueOrders?.reduce((sum, o) => sum + Number(o.total_price), 0) || 0) + productSalesTotal;

  let customersQuery = supabase
    .from("customers")
    .select("id", { count: "exact" })
    .gte("created_at", `${from}T00:00:00Z`)
    .lte("created_at", `${to}T23:59:59Z`);
  if (!target.all) customersQuery = customersQuery.eq("branch_id", target.branchId);

  const { count: newCustomers } = await customersQuery;

  let expensesQuery = supabase
    .from("expenses")
    .select("amount")
    .gte("created_at", `${from}T00:00:00Z`)
    .lte("created_at", `${to}T23:59:59Z`);
  if (!target.all) expensesQuery = expensesQuery.eq("branch_id", target.branchId);

  const { data: expenses } = await expensesQuery;
  const totalExpenses = expenses?.reduce((sum, e) => sum + Number(e.amount), 0) || 0;

  let employeesQuery = supabase
    .from("employees")
    .select("salary")
    .eq("is_active", true);
  if (!target.all) employeesQuery = employeesQuery.eq("branch_id", target.branchId);

  const { data: employees } = await employeesQuery;
  const totalSalaries = employees?.reduce((sum, e) => sum + Number(e.salary || 0), 0) || 0;

  const totalProfile = totalIncome - totalExpenses - totalSalaries;

  return {
    ok: true,
    data: {
      totalOrders: totalOrdersWithProducts,
      completedOrders: completedOrders || 0,
      incompleteOrders: incompleteOrders || 0,
      totalIncome: totalIncome + productSalesTotal,
      totalRevenue,
      totalExpenses,
      totalSalaries,
      totalProfile,
      newCustomers: newCustomers || 0,
    },
  };
}

export async function getServiceDistributionAction(
  filters: ReportFilters
): Promise<{ ok: true; data: ServiceDistribution[] } | { ok: false; error: string }> {
  const dict = await getDict();
  const scope = await getReportsScope();
  const target = resolveBranchTarget(scope, filters.branchId);
  if (!target) return { ok: false, error: dict.reports.notAuthorized };

  const supabase = await createClient();
  const { from, to } = getDateRange(filters.period, filters.startDate, filters.endDate);

  let itemsQuery = supabase
    .from("order_items")
    .select(`
      service_id,
      service_name,
      orders!inner (
        branch_id,
        created_at
      )
    `)
    .gte("orders.created_at", `${from}T00:00:00Z`)
    .lte("orders.created_at", `${to}T23:59:59Z`);
  if (!target.all) itemsQuery = itemsQuery.eq("orders.branch_id", target.branchId);

  const { data: items } = await itemsQuery;

  if (!items || items.length === 0) {
    return { ok: true, data: [] };
  }

  const serviceMap = new Map<string, { name: string; count: number }>();

  for (const item of items) {
    const key = item.service_id;
    const existing = serviceMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      serviceMap.set(key, { name: item.service_name, count: 1 });
    }
  }

  const total = items.length;
  const data: ServiceDistribution[] = Array.from(serviceMap.entries())
    .map(([service_id, { name, count }]) => ({
      service_id,
      service_name: name,
      order_count: count,
      percentage: Math.round((count / total) * 10000) / 100,
    }))
    .sort((a, b) => b.order_count - a.order_count);

  return { ok: true, data };
}

export async function getAttendanceAction(
  filters: ReportFilters
): Promise<{ ok: true; data: AttendanceData[] } | { ok: false; error: string }> {
  const dict = await getDict();
  const scope = await getReportsScope();
  const target = resolveBranchTarget(scope, filters.branchId);
  if (!target) return { ok: false, error: dict.reports.notAuthorized };

  const supabase = await createClient();
  const { from, to } = getDateRange(filters.period, filters.startDate, filters.endDate);

  let attendanceQuery = supabase
    .from("attendance")
    .select(`
      date,
      employee_id,
      first_login,
      last_logout,
      employees!inner (
        id,
        name,
        matricule
      )
    `)
    .gte("date", from)
    .lte("date", to);
  if (!target.all) attendanceQuery = attendanceQuery.eq("branch_id", target.branchId);

  const { data: attendance } = await attendanceQuery
    .order("date", { ascending: false })
    .order("first_login", { ascending: true });

  if (!attendance || attendance.length === 0) {
    return { ok: true, data: [] };
  }

  const dateMap = new Map<string, AttendanceData["employees"]>();

  for (const record of attendance) {
    const dateKey = record.date;
    const existing = dateMap.get(dateKey) || [];
    existing.push({
      id: record.employees.id,
      name: record.employees.name,
      matricule: record.employees.matricule,
      first_login: record.first_login,
      last_logout: record.last_logout,
    });
    dateMap.set(dateKey, existing);
  }

  const data: AttendanceData[] = Array.from(dateMap.entries())
    .map(([date, employees]) => ({ date, employees }))
    .sort((a, b) => b.date.localeCompare(a.date));

  return { ok: true, data };
}

export async function getBranchesAction(): Promise<
  | { ok: true; branches: { id: string; name: string }[] }
  | { ok: false; error: string }
> {
  const dict = await getDict();
  const scope = await getReportsScope();

  const supabase = await createClient();

  let query = supabase
    .from("branches")
    .select("id, name")
    .is("deleted_at", null);
  if (!scope.isGlobal) {
    query = query.in("id", scope.branchIds.length ? scope.branchIds : ["00000000-0000-0000-0000-000000000000"]);
  }

  const { data, error } = await query.order("name");

  if (error) return { ok: false, error: dict.reports.notAuthorized };

  return { ok: true, branches: data || [] };
}