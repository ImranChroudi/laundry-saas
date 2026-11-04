"use server";

import { requireAdmin } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import { utcToday, utcYesterday } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type DashboardAttendanceRow = {
  id: string;
  date: string;
  first_login: string;
  last_logout: string | null;
  employee: { name: string } | null;
  branch: { name: string } | null;
};

export type AdminDashboardReport = {
  todayOrders: number;
  todayIncom: number;
  completedOrders: number;
  newCustomers: number;
  allOrders: number;
  finishedOrders: number;
  oldOrders: number;
  totalCustomers: number;
  monthlyIncome: number;
  todayExpenses: number;
  todayRevenue: number;
  todayProfile: number;
  todayAttendance: DashboardAttendanceRow[];
  yesterdayAttendance: DashboardAttendanceRow[];
};

export type AdminDashboardResult =
  | { ok: true; report: AdminDashboardReport }
  | { ok: false; error: string };

type CountThen = PromiseLike<{ count?: number | null; error?: unknown }>;
type DataThen<T> = PromiseLike<{ data?: T[] | null; error?: unknown }>;

async function safeCount(then: CountThen, label: string): Promise<number> {
  try {
    const { count, error } = await then;
    if (error) {
      console.error(`[admin-dashboard] ${label} count failed`, error);
    }
    return count ?? 0;
  } catch (error) {
    console.error(`[admin-dashboard] ${label} count failed`, error);
    return 0;
  }
}

async function safeSum<T extends Record<string, number | null>>(
  then: DataThen<T>,
  label: string,
  field: keyof T,
): Promise<number> {
  try {
    const { data, error } = await then;
    if (error) {
      console.error(`[admin-dashboard] ${label} sum failed`, error);
      return 0;
    }
    return (data ?? []).reduce((sum, row) => sum + Number(row[field] || 0), 0);
  } catch (error) {
    console.error(`[admin-dashboard] ${label} sum failed`, error);
    return 0;
  }
}

// Chainable branch scope: super_admin (null) stays global; a single assigned
// branch uses eq, multiple use in. Mirrors has_branch_access RLS semantics.
type Scopeable = {
  eq(column: string, value: string): Scopeable;
  in(column: string, values: string[]): Scopeable;
};

function withBranchScope<T extends Scopeable>(
  query: T,
  branchScope: string[] | null,
): T {
  if (!branchScope) return query;
  if (branchScope.length === 1) {
    return (query.eq("branch_id", branchScope[0]) as unknown) as T;
  }
  return (query.in("branch_id", branchScope) as unknown) as T;
}

export async function getAdminDashboardAction(): Promise<AdminDashboardResult> {
  let session: Awaited<ReturnType<typeof requireAdmin>> | null = null;
  try {
    session = await requireAdmin();
  } catch {
    return { ok: false, error: "unauthorized" };
  }

  const supabase = await createClient();

  const branchScope =
    session.profile.role === ROLE.SUPER_ADMIN
      ? null
      : session.access.branchScope.branchIds;

  const today = utcToday();
  const yesterday = utcYesterday();
  const todayStart = `${today}T00:00:00.000Z`;
  const monthStart = `${today.slice(0, 7)}-01T00:00:00.000Z`;
  const oldCutoff = new Date(
    Date.now() - 30 * 24 * 60 * 60 * 1000,
  ).toISOString();

  const [
    todayOrdersCount,
    todayIncomSum,
    completedTodayCount,
    newCustomersCount,
    allOrdersCount,
    finishedCount,
    oldCount,
    totalCustomersCount,
    monthlySum,
    todayRevenueSum,
    todayExpensesSum,
    todayProductSalesSum,
    monthlyProductSalesSum,
    attendanceResult,
  ] = await Promise.all([
    safeCount(
      withBranchScope(
        supabase.from("orders").select("id", { count: "exact", head: true }),
        branchScope,
      ).gte("created_at", todayStart),
      "todayOrders",
    ),
    safeSum(
      withBranchScope(
        supabase.from("orders").select("total_price"),
        branchScope,
      ).eq("paid", true).gte("created_at", todayStart),
      "todayIncom",
      "total_price",
    ),
    safeCount(
      withBranchScope(
        supabase
          .from("orders")
          .select("id", { count: "exact", head: true }),
        branchScope,
      ).eq("status", "completed").gte("completed_at", todayStart),
      "completedOrders",
    ),
    safeCount(
      withBranchScope(
        supabase.from("customers").select("id", { count: "exact", head: true }),
        branchScope,
      ).gte("created_at", todayStart),
      "newCustomers",
    ),
    safeCount(
      withBranchScope(
        supabase.from("orders").select("id", { count: "exact" }),
        branchScope,
      ),
      "allOrders",
    ),
    safeCount(
      withBranchScope(
        supabase
          .from("orders")
          .select("id", { count: "exact", head: true }),
        branchScope,
      ).in("status", ["completed", "cancelled"]),
      "finishedOrders",
    ),
    safeCount(
      withBranchScope(
        supabase
          .from("orders")
          .select("id", { count: "exact", head: true }),
        branchScope,
      ).in("status", ["pending", "ready"]).lt("created_at", oldCutoff),
      "oldOrders",
    ),
    safeCount(
      withBranchScope(
        supabase.from("customers").select("id", { count: "exact", head: true }),
        branchScope,
      ).eq("is_deleted", false),
      "totalCustomers",
    ),
    safeSum(
      withBranchScope(
        supabase.from("orders").select("total_price"),
        branchScope,
      ).eq("paid", true).gte("created_at", monthStart),
      "monthlyIncome",
      "total_price",
    ),
    safeSum(
      withBranchScope(
        supabase.from("orders").select("total_price"),
        branchScope,
      ).gte("created_at", todayStart),
      "todayRevenue",
      "total_price",
    ),
    safeSum(
      withBranchScope(
        supabase.from("expenses").select("amount"),
        branchScope,
      ).gte("created_at", todayStart),
      "todayExpenses",
      "amount",
    ),
    safeSum(
      withBranchScope(
        supabase.from("product_sales").select("total_price"),
        branchScope,
      ).gte("created_at", todayStart),
      "todayProductSales",
      "total_price",
    ),
    safeSum(
      withBranchScope(
        supabase.from("product_sales").select("total_price"),
        branchScope,
      ).gte("created_at", monthStart),
      "monthlyProductSales",
      "total_price",
    ),
    withBranchScope(
      supabase
        .from("attendance")
        .select(
          "id, date, first_login, last_logout, employee:employees(name), branch:branches(name)",
        ),
      branchScope,
    ).in("date", [today, yesterday]).order("date", { ascending: false }),
  ]);

  const attendanceRows = (attendanceResult.data ??
    []) as unknown as DashboardAttendanceRow[];

  return {
    ok: true,
    report: {
      todayOrders: todayOrdersCount,
      todayIncom: todayIncomSum + todayProductSalesSum,
      completedOrders: completedTodayCount,
      newCustomers: newCustomersCount,
      allOrders: allOrdersCount,
      finishedOrders: finishedCount,
      oldOrders: oldCount,
      totalCustomers: totalCustomersCount,
      monthlyIncome: monthlySum + monthlyProductSalesSum,
      todayExpenses: todayExpensesSum,
      todayRevenue: todayRevenueSum,
      todayProfile: todayIncomSum + todayProductSalesSum - todayExpensesSum,
      todayAttendance: attendanceRows.filter((row) => row.date === today),
      yesterdayAttendance: attendanceRows.filter(
        (row) => row.date === yesterday,
      ),
    },
  };
}
