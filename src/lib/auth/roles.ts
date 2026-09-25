import type { Database } from "@/types/database";

export type Role = Database["public"]["Enums"]["user_role"];

export const ROLE = {
  SUPER_ADMIN: "super_admin",
  ADMIN: "admin",
  ACCOUNTANT: "accountant",
  BRANCH_EMPLOYEE: "branch_employee",
} as const satisfies Record<string, Role>;

/**
 * Roles allowed to sign in to the admin dashboard.
 * `branch_employee` is intentionally excluded; those users land on `/branch`.
 * The accountant signs into `/admin` but is routed to the financial view.
 */
export const ADMIN_LOGIN_ROLES: readonly Role[] = [
  ROLE.SUPER_ADMIN,
  ROLE.ADMIN,
  ROLE.ACCOUNTANT,
];

/** Roles allowed to sign in to the employee-facing branch home. */
export const BRANCH_LOGIN_ROLES: readonly Role[] = [ROLE.BRANCH_EMPLOYEE];

/** Roles with full operational access on their (assigned) branches. */
export const OPERATIONAL_ROLES: readonly Role[] = [
  ROLE.SUPER_ADMIN,
  ROLE.ADMIN,
];

/** Roles that may view financial data (branch-scoped for admin/accountant). */
export const FINANCIAL_ROLES: readonly Role[] = [
  ROLE.SUPER_ADMIN,
  ROLE.ADMIN,
  ROLE.ACCOUNTANT,
];

/** Super Admin is the only role that manages users and branches globally. */
export function canManageUsers(role: Role | null | undefined): boolean {
  return role === ROLE.SUPER_ADMIN;
}

export function canAccessDashboard(role: Role | null | undefined): boolean {
  return !!role && (ADMIN_LOGIN_ROLES as readonly string[]).includes(role);
}

export function canOperate(role: Role | null | undefined): boolean {
  return !!role && (OPERATIONAL_ROLES as readonly string[]).includes(role);
}

export function canAccessFinancial(role: Role | null | undefined): boolean {
  return !!role && (FINANCIAL_ROLES as readonly string[]).includes(role);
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