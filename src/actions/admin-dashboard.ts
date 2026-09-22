"use server";

import { requireAdmin } from "@/lib/auth/guard";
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

async function safeSum<T extends { total_price: number }>(
  then: DataThen<T>,
  label: string
): Promise<number> {
  try {
    const { data, error } = await then;
    if (error) {
      console.error(`[admin-dashboard] ${label} sum failed`, error);
      return 0;
    }
    return (data ?? []).reduce((sum, row) => sum + Number(row.total_price || 0), 0);
  } catch (error) {
    console.error(`[admin-dashboard] ${label} sum failed`, error);
    return 0;
  }
}

export async function getAdminDashboardAction(): Promise<AdminDashboardResult> {
  try {
    await requireAdmin();
  } catch {
    return { ok: false, error: "unauthorized" };
  }

  const supabase = await createClient();

  const today = utcToday();
  const yesterday = utcYesterday();
  const todayStart = `${today}T00:00:00.000Z`;
  const monthStart = `${today.slice(0, 7)}-01T00:00:00.000Z`;
  const oldCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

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
    attendanceResult,
  ] = await Promise.all([
    safeCount(
      supabase.from("orders").select("id", { count: "exact", head: true }).gte("created_at", todayStart),
      "todayOrders"
    ),
    safeSum(
      supabase.from("orders").select("total_price").gte("created_at", todayStart),
      "todayIncom"
    ),
    safeCount(
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("status", "completed")
        .gte("completed_at", todayStart),
      "completedOrders"
    ),
    safeCount(
      supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .eq("is_deleted", false)
        .gte("created_at", todayStart),
      "newCustomers"
    ),
    safeCount(
      supabase.from("orders").select("id", { count: "exact", head: true }),
      "allOrders"
    ),
    safeCount(
      supabase.from("orders").select("id", { count: "exact", head: true }).in("status", ["completed", "cancelled"]),
      "finishedOrders"
    ),
    safeCount(
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "ready"])
        .lt("created_at", oldCutoff),
      "oldOrders"
    ),
    safeCount(
      supabase.from("customers").select("id", { count: "exact", head: true }).eq("is_deleted", false),
      "totalCustomers"
    ),
    safeSum(
      supabase.from("orders").select("total_price").gte("created_at", monthStart),
      "monthlyIncome"
    ),
    supabase
      .from("attendance")
      .select("id, date, first_login, last_logout, employee:employees(name), branch:branches(name)")
      .in("date", [today, yesterday])
      .order("date", { ascending: false }),
  ]);

  const attendanceRows =
    (attendanceResult.data ?? []) as unknown as DashboardAttendanceRow[];

  return {
    ok: true,
    report: {
      todayOrders: todayOrdersCount,
      todayIncom: todayIncomSum,
      completedOrders: completedTodayCount,
      newCustomers: newCustomersCount,
      allOrders: allOrdersCount,
      finishedOrders: finishedCount,
      oldOrders: oldCount,
      totalCustomers: totalCustomersCount,
      monthlyIncome: monthlySum,
      todayAttendance: attendanceRows.filter((row) => row.date === today),
      yesterdayAttendance: attendanceRows.filter((row) => row.date === yesterday),
    },
  };
}