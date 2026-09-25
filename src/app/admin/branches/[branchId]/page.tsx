import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BranchDetailBoard } from "./branch-detail-board";
import type { BranchSectionErrors } from "./branch-detail-board";
import type { AttendanceRow, RecentOrderRow, CounterRow, CashRow } from "./types";

import { requireOperational } from "@/lib/auth/guard";
import { utcToday, utcYesterday } from "@/lib/dates";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "تفاصيل الفرع — دار الغسيل",
};

export default async function BranchDetailPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  await requireOperational();
  const dict = await getDict();

  const supabase = await createClient();

  const today = utcToday();
  const yesterday = utcYesterday();

  const [
    { data: branch, error: branchError },
    employeesResult,
    servicesResult,
    expensesResult,
    logsResult,
    accessResult,
    attendanceResult,
    punchesResult,
    isSuperResult,
    ordersResult,
    counterResult,
    cashResult,
  ] = await Promise.all([
    supabase
      .from("branches")
      .select(
        "id, name, email, phone, cash_balance, is_active, is_deleted, created_at, updated_at, last_login, last_logout"
      )
      .eq("id", branchId)
      .maybeSingle(),
    supabase
      .from("employees")
      .select("*")
      .eq("branch_id", branchId)
      .order("name", { ascending: true }),
    supabase
      .from("services")
      .select("*")
      .eq("branch_id", branchId)
      .order("name", { ascending: true }),
    supabase
      .from("expenses")
      .select("*")
      .eq("branch_id", branchId)
      .order("created_at", { ascending: false }),
    supabase
      .from("branch_cash_log")
      .select("*")
      .eq("branch_id", branchId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("branch_user_access")
      .select("user_id")
      .eq("branch_id", branchId),
    supabase
      .from("attendance")
      .select(
        "id, date, first_login, last_logout, employee:employees(name, matricule, is_active)"
      )
      .eq("branch_id", branchId)
      .in("date", [today, yesterday])
      .order("date", { ascending: false }),
    supabase
      .from("attendance_punches")
      .select(
        "id, punch_type, punched_at, employee:employees(name, matricule)"
      )
      .eq("branch_id", branchId)
      .order("punched_at", { ascending: false })
      .limit(25),
    supabase.rpc("is_super_admin"),
    supabase
      .from("orders")
      .select(
        "order_number, status, paid, total_price, created_at, customer:customers(name, phone)"
      )
      .eq("branch_id", branchId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("branch_order_counters")
      .select("branch_id, branch:branches(name), current_order_number")
      .eq("branch_id", branchId)
      .maybeSingle(),
    supabase
      .from("branch_cash")
      .select("balance")
      .eq("branch_id", branchId)
      .maybeSingle(),
  ]);

  if (branchError || !branch) {
    if (branchError) {
      console.error(
        `[branch-detail] branch query failed for ${branchId}`,
        branchError
      );
    }
    notFound();
  }

  // Ensure branch_order_counters exists for this branch
  let counterData = counterResult.data;
  if (!counterData) {
    // Check if orders exist to determine starting number
    const { data: maxOrder } = await supabase
      .from("orders")
      .select("order_number")
      .eq("branch_id", branchId)
      .order("order_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    
    const startNumber = maxOrder?.order_number ?? 0;
    
    const { data: newCounter, error: createCounterError } = await supabase
      .from("branch_order_counters")
      .insert({
        branch_id: branchId,
        current_order_number: startNumber,
      })
      .select("branch_id, branch:branches(name), current_order_number")
      .maybeSingle();
    
    if (!createCounterError && newCounter) {
      counterData = newCounter;
    }
  }

  const errors: BranchSectionErrors = {
    employees: !!employeesResult.error,
    services: !!servicesResult.error,
    expenses: !!expensesResult.error,
    cashLog: !!logsResult.error,
    access: !!accessResult.error,
    attendance: !!attendanceResult.error,
    punches: !!punchesResult.error,
    orders: !!ordersResult.error,
    counter: !!counterResult.error,
    cash: !!cashResult.error,
    permissions: !!isSuperResult.error,
  };

  for (const [key, result] of Object.entries({
    employees: employeesResult,
    services: servicesResult,
    expenses: expensesResult,
    cashLog: logsResult,
    access: accessResult,
    attendance: attendanceResult,
    punches: punchesResult,
    orders: ordersResult,
    counter: counterResult,
    cash: cashResult,
    permissions: isSuperResult,
  })) {
    if (result.error) {
      console.error(`[branch-detail] ${String(key)} query failed for ${branchId}`, result.error);
    }
  }

  const attendanceRows = (attendanceResult.data ?? []) as AttendanceRow[];
  const todayAttendance = attendanceRows.filter((row) => row.date === today);
  const yesterdayAttendance = attendanceRows.filter(
    (row) => row.date === yesterday
  );

  return (
    <BranchDetailBoard
      dict={dict}
      branch={branch}
      employees={employeesResult.data ?? []}
      services={servicesResult.data ?? []}
      expenses={expensesResult.data ?? []}
      logs={logsResult.data ?? []}
      orders={(ordersResult.data ?? []) as RecentOrderRow[]}
      todayAttendance={todayAttendance}
      yesterdayAttendance={yesterdayAttendance}
      punches={punchesResult.data ?? []}
      counter={(counterData ?? null) as CounterRow | null}
      cash={(cashResult.data ?? null) as CashRow | null}
      canAdjustCash={isSuperResult.data === true}
      accountHasUser={(accessResult.data?.length ?? 0) > 0}
      errors={errors}
    />
  );
}