import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BranchDetailBoard } from "./branch-detail-board";
import type { AttendanceRow } from "./types";

import { requireAdmin } from "@/lib/auth/guard";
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
  await requireAdmin();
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
  ] = await Promise.all([
    supabase
      .from("branches")
      .select(
        "id, name, email, phone, is_active, is_deleted, cash_balance, created_at, updated_at"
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
  ]);

  if (!branch || branchError) notFound();

  const hasError = !![
    branchError,
    employeesResult.error,
    servicesResult.error,
    expensesResult.error,
    logsResult.error,
    accessResult.error,
    attendanceResult.error,
    punchesResult.error,
    isSuperResult.error,
  ].find(Boolean);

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
      todayAttendance={todayAttendance}
      yesterdayAttendance={yesterdayAttendance}
      punches={punchesResult.data ?? []}
      canAdjustCash={isSuperResult.data === true}
      accountHasUser={(accessResult.data?.length ?? 0) > 0}
      initialError={hasError ? dict.branchDetail.genericError : null}
    />
  );
}