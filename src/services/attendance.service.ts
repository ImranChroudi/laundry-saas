import "server-only";

import { getSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import type { QueryResult } from "./result";

export type Attendance = Database["public"]["Tables"]["attendance"]["Row"];
export type AttendancePunch =
  Database["public"]["Tables"]["attendance_punches"]["Row"];
export type Employee = Database["public"]["Tables"]["employees"]["Row"];

/** Attendance row with the employee it belongs to. */
export type AttendanceSummaryRow = Pick<
  Attendance,
  "id" | "date" | "first_login" | "last_logout"
> & {
  employee: Pick<Employee, "name" | "matricule" | "is_active"> | null;
};

/** Punch row with the employee it belongs to. */
export type AttendancePunchRow = Pick<
  AttendancePunch,
  "id" | "punch_type" | "punched_at"
> & {
  employee: Pick<Employee, "name" | "matricule"> | null;
};

/** Attendance rows of one branch for the given local dates, newest first. */
export async function getBranchAttendanceForDates(
  branchId: string,
  dates: string[]
): Promise<QueryResult<AttendanceSummaryRow>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("attendance")
    .select(
      "id, date, first_login, last_logout, employee:employees(name, matricule, is_active)"
    )
    .eq("branch_id", branchId)
    .in("date", dates)
    .order("date", { ascending: false });

  return { rows: (data ?? []) as AttendanceSummaryRow[], error };
}

/** Most recent punches of a branch, newest first. */
export async function getBranchRecentPunches(
  branchId: string,
  limit = 25
): Promise<QueryResult<AttendancePunchRow>> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from("attendance_punches")
    .select("id, punch_type, punched_at, employee:employees(name, matricule)")
    .eq("branch_id", branchId)
    .order("punched_at", { ascending: false })
    .limit(limit);

  return { rows: (data ?? []) as AttendancePunchRow[], error };
}
