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