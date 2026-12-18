import type {
  ActiveEmployee,
  BranchHomeAttendance,
  BranchHomeEmployee,
} from "./types";

/** localStorage key for the employee remembered on this device. */
export function storageKey(branchId: string | null) {
  return branchId ? `bl_checkin_${branchId}` : null;
}

/** Read the remembered employee. Safe on the server (returns null). */
export function readStoredActive(
  branchId: string | null
): ActiveEmployee | null {
  if (typeof window === "undefined") return null;

  const key = storageKey(branchId);
  if (!key) return null;

  const raw = localStorage.getItem(key);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as ActiveEmployee;
  } catch {
    localStorage.removeItem(key);
    return null;
  }
}

/** Persist (or clear) the remembered employee for this branch. */
export function storeActive(
  branchId: string | null,
  next: ActiveEmployee | null
) {
  const key = storageKey(branchId);
  if (!key) return;

  if (next) localStorage.setItem(key, JSON.stringify(next));
  else localStorage.removeItem(key);
}

/**
 * The DB is the source of truth: this device's remembered employee counts as
 * active only while their attendance row still has no logout.
 */
export function resolveCurrentlyActive(
  active: ActiveEmployee | null,
  employees: BranchHomeEmployee[],
  todayAttendance: BranchHomeAttendance[]
): ActiveEmployee | null {
  if (!active) return null;

  const employee = employees.find((e) => e.matricule === active.matricule);
  if (!employee) return null;

  const stillPresent = todayAttendance.some(
    (row) => row.employee_id === employee.id && !row.last_logout
  );

  return stillPresent ? active : null;
}
