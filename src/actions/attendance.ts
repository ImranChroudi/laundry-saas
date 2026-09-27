"use server";

import { revalidatePath } from "next/cache";

import { requireBranch } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import { checkInOutSchema } from "@/lib/validators/attendance";

type AttendanceResult =
  | { ok: true; code: string }
  | { ok: false; error: string };

type AttendanceCallbacks = {
  ok: boolean;
  code: string;
};

async function findEmployee(
  branchId: string,
  matricule: string,
  requireActive: boolean
) {
  const supabase = await createClient();
  let query = supabase
    .from("employees")
    .select("id, name")
    .eq("branch_id", branchId)
    .eq("matricule", matricule);
  if (requireActive) query = query.eq("is_active", true);
  const { data } = await query.maybeSingle();
  return data;
}

export async function checkInAction(
  input: unknown
): Promise<AttendanceResult> {
  const dict = await getDict();
  const session = await requireBranch();
  const parsed = checkInOutSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.branchHome.matriculeInvalid };
  }

  // Only the caller's own (active) branch may be used, blocking cross-branch
  // check-ins with a foreign branch_id + matricule pair.
  if (!session.branch || session.branch.id !== parsed.data.branch_id) {
    return { ok: false, error: dict.branchDetail.notAuthorized };
  }

  const employee = await findEmployee(
    parsed.data.branch_id,
    parsed.data.matricule,
    true
  );
  if (!employee) {
    return { ok: false, error: dict.branchHome.matriculeNotFound };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("branch_check_in", {
    p_branch_id: parsed.data.branch_id,
    p_employee_id: employee.id,
  });
  if (error || !data) {
    return { ok: false, error: dict.branchDetail.genericError };
  }

  const result = data as unknown as AttendanceCallbacks;
  if (!result.ok) {
    if (result.code === "EMPLOYEE_NOT_FOUND") {
      return { ok: false, error: dict.branchHome.matriculeNotFound };
    }
    return { ok: false, error: dict.branchDetail.genericError };
  }

  revalidatePath("/branch");
  revalidatePath(`/admin/branches/${parsed.data.branch_id}`);
  return { ok: true, code: result.code };
}

export async function checkOutAction(
  input: unknown
): Promise<AttendanceResult> {
  const dict = await getDict();
  const session = await requireBranch();
  const parsed = checkInOutSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.branchHome.matriculeInvalid };
  }

  // Only the caller's own branch may be used, blocking cross-branch
  // check-outs with a foreign branch_id + matricule pair.
  if (!session.branch || session.branch.id !== parsed.data.branch_id) {
    return { ok: false, error: dict.branchDetail.notAuthorized };
  }

  // Check-out must still be possible if the admin deactivated them mid-shift.
  const employee = await findEmployee(
    parsed.data.branch_id,
    parsed.data.matricule,
    false
  );
  if (!employee) {
    return { ok: false, error: dict.branchHome.matriculeNotFound };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("branch_check_out", {
    p_branch_id: parsed.data.branch_id,
    p_employee_id: employee.id,
  });
  if (error || !data) {
    return { ok: false, error: dict.branchDetail.genericError };
  }

  const result = data as unknown as AttendanceCallbacks;
  if (!result.ok) {
    if (result.code === "NOT_PRESENT") {
      return { ok: false, error: dict.branchHome.notPresent };
    }
    return { ok: false, error: dict.branchDetail.genericError };
  }

  revalidatePath("/branch");
  revalidatePath(`/admin/branches/${parsed.data.branch_id}`);
  return { ok: true, code: result.code };
}