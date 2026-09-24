import type { Database } from "@/types/database";

export type Role = Database["public"]["Enums"]["user_role"];

export const ROLE = {
  SUPER_ADMIN: "super_admin",
  ADMIN: "admin",
  BRANCH_EMPLOYEE: "branch_employee",
} as const satisfies Record<string, Role>;

/**
 * Roles allowed to sign in to the admin dashboard.
 * `branch_employee` is intentionally excluded; those users land on `/branch`.
 */
export const ADMIN_LOGIN_ROLES: readonly Role[] = [
  ROLE.SUPER_ADMIN,
  ROLE.ADMIN,
];

/** Roles allowed to sign in to the employee-facing branch home. */
export const BRANCH_LOGIN_ROLES: readonly Role[] = [ROLE.BRANCH_EMPLOYEE];

export function canAccessDashboard(role: Role | null | undefined): boolean {
  return !!role && (ADMIN_LOGIN_ROLES as readonly string[]).includes(role);
}

// ── Admin permission model ────────────────────────────────────────────────────
// Flat permission keys, same contract the SQL helpers enforce at the database
// layer (public.admin_permissions.permissions jsonb + public.can_write_table
// / public.has_permission). super_admin ALWAYS passes every check; `admin`
// rows are gated by their granted keys + the branches they're assigned to.

export type AdminPermissionKey =
  | "branches.view"
  | "branches.create"
  | "branches.edit"
  | "branches.toggle"
  | "branches.delete"
  | "branches.branch_manage"
  | "employees.view"
  | "employees.create"
  | "employees.edit"
  | "employees.delete"
  | "services.view"
  | "services.create"
  | "services.edit"
  | "services.delete"
  | "expenses.view"
  | "expenses.create"
  | "expenses.edit"
  | "expenses.delete"
  | "expenses.adjust_cash"
  | "attendance.view"
  | "attendance.create"
  | "attendance.edit"
  | "attendance.punch"
  | "customers.view"
  | "customers.create"
  | "customers.edit"
  | "customers.delete"
  | "orders.view"
  | "orders.create"
  | "orders.edit"
  | "orders.delete"
  | "orders.counters_manage"
  | "customers.orders_manage"
  | "reports.view"
  | "admin_users.manage"
  | "branch_cash.manage";

export const ALL_ADMIN_PERMISSIONS: readonly AdminPermissionKey[] = [
  "branches.view",
  "branches.create",
  "branches.edit",
  "branches.toggle",
  "branches.delete",
  "branches.branch_manage",
  "employees.view",
  "employees.create",
  "employees.edit",
  "employees.delete",
  "services.view",
  "services.create",
  "services.edit",
  "services.delete",
  "expenses.view",
  "expenses.create",
  "expenses.edit",
  "expenses.delete",
  "expenses.adjust_cash",
  "attendance.view",
  "attendance.create",
  "attendance.edit",
  "attendance.punch",
  "customers.view",
  "customers.create",
  "customers.edit",
  "customers.delete",
  "orders.view",
  "orders.create",
  "orders.edit",
  "orders.delete",
  "orders.counters_manage",
  "customers.orders_manage",
  "reports.view",
  "admin_users.manage",
  "branch_cash.manage",
];

/** Write-level keys for a module (excludes the `.view` toggle). */
const MODULE_WRITE_KEYS = (module: string): readonly AdminPermissionKey[] =>
  ALL_ADMIN_PERMISSIONS.filter(
    (k) => k.startsWith(`${module}.`) && k !== `${module}.view`
  );

/** True when the profile holds a write-level key for the module (super always). */
export function canWriteModule(
  profile: { role: Role },
  permissions: readonly string[],
  module: string
): boolean {
  if (profile.role === ROLE.SUPER_ADMIN) return true;
  if (profile.role !== ROLE.ADMIN) return false;
  return MODULE_WRITE_KEYS(module).some((k) => permissions.includes(k));
}

/** Single permission key check (super always passes). */
export function hasPermission(
  profile: { role: Role },
  permissions: readonly string[],
  key: AdminPermissionKey
): boolean {
  if (profile.role === ROLE.SUPER_ADMIN) return true;
  if (profile.role !== ROLE.ADMIN) return false;
  return permissions.includes(key);
}

/** Branch-scoped admin access for the request, mirrors SQL has_branch_access. */
export type BranchScope = {
  /** branch ids the profile is assigned to (empty = none). */
  branchIds: string[];
  /** Set when role is super_admin (global). */
  isGlobal: boolean;
};

export function toBranchScope(
  role: Role,
  assignedBranchIds: string[]
): BranchScope {
  return {
    branchIds: role === ROLE.SUPER_ADMIN ? [] : assignedBranchIds,
    isGlobal: role === ROLE.SUPER_ADMIN,
  };
}

export function hasBranchScopeAccess(
  scope: BranchScope,
  branchId: string
): boolean {
  return scope.isGlobal || scope.branchIds.includes(branchId);
}

/**
 * True when the profile may write to `module` on `branchId`:
 * super_admin global; admin needs branch assignment + a write key; employees
 * never pass (staff writes use their own dedicated policies). Mirrors the SQL
 * `public.can_write_table(branch, module)` used by the RLS policies.
 */
export function canWriteScoped(
  profile: { role: Role },
  permissions: readonly string[],
  scope: BranchScope,
  branchId: string,
  module: string
): boolean {
  if (profile.role === ROLE.SUPER_ADMIN) return true;
  if (profile.role !== ROLE.ADMIN) return false;
  return (
    hasBranchScopeAccess(scope, branchId) && canWriteModule(profile, permissions, module)
  );
}

/** Anyone allowed to authenticate at all (admins + branch employees). */
export function canLogin(role: Role | null | undefined): boolean {
  return (
    canAccessDashboard(role) ||
    (!!role && (BRANCH_LOGIN_ROLES as readonly string[]).includes(role))
  );
}

export function isBranchEmployee(role: Role | null | undefined): boolean {
  return role === ROLE.BRANCH_EMPLOYEE;
}

// 2FA verification code
export const AUTH_CODE = {
  LENGTH: 6,
  TTL_MS: 5 * 60 * 1000, // 5 minutes
  MAX_ATTEMPTS: 5,
  RESEND_COOLDOWN_MS: 60 * 1000, // 1 minute
} as const;