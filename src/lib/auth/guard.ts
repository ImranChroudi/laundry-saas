import { redirect } from "next/navigation";

import {
  ROLE,
  canAccessDashboard,
  canLogin,
  isBranchEmployee,
  toBranchScope,
  type BranchScope,
  type Role,
} from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

export type PendingLoginState = "pending" | "expired" | "none";

export type AdminAccess = {
  /** Branch ids the profile may operate on (super_admin = global). */
  branchScope: BranchScope;
};

export type AdminUser = {
  user: { id: string; email?: string | null };
  profile: {
    id: string;
    role: Role;
    full_name: string;
    is_active: boolean;
  };
  /** Branch scope this admin may operate with (mirrors SQL has_branch_access). */
  access: AdminAccess;
};

export async function getCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function getProfileByUserId(userId: string) {
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name, is_active")
    .eq("id", userId)
    .maybeSingle();
  return profile;
}

/**
 * The login_codes row is the source of truth for the 2FA gate:
 * an unverified, unexpired code = the user's login is NOT complete.
 */
export async function pendingLoginState(userId: string): Promise<PendingLoginState> {
  const supabase = await createClient();
  const { data: code } = await supabase
    .from("login_codes")
    .select("id, expires_at")
    .eq("user_id", userId)
    .is("verified_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!code) return "none";
  return new Date(code.expires_at) > new Date() ? "pending" : "expired";
}

/** Gate for all /admin/**: authenticated + authorized role + no pending 2FA. */
export async function requireAdmin(): Promise<AdminUser> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const profile = await getProfileByUserId(user.id);
  if (!profile || !canAccessDashboard(profile.role)) {
    await supabase.auth.signOut();
    redirect("/login");
  }

  const state = await pendingLoginState(user.id);
  if (state === "pending") redirect("/verify");
  if (state === "expired") {
    await supabase.auth.signOut();
    redirect("/login");
  }

  const adminAccess = await buildAdminAccess(profile);

  return {
    user: { id: user.id, email: user.email },
    profile,
    access: adminAccess,
  };
}

/** Fetch the admin's granted branch scope for action guards. */
export async function buildAdminAccess(profile: {
  id: string;
  role: Role;
}): Promise<AdminAccess> {
  const supabase = await createClient();

  const { data: accessRows } = await supabase
    .from("branch_user_access")
    .select("branch_id")
    .eq("user_id", profile.id);

  return {
    branchScope: toBranchScope(
      profile.role,
      (accessRows ?? []).map((row) => row.branch_id)
    ),
  };
}

/**
 * True when `session` may operate on `branchId` (RSL-mirror): super_admin is
 * global; admin/accountant must be assigned. Use in server actions before any
 * branch-scoped write/read so bad branch ids are rejected without hitting RLS.
 */
export function canAccessBranch(
  session: AdminUser | null | undefined,
  branchId: string | null | undefined
): boolean {
  if (!session || !branchId) return false;
  if (session.profile.role === ROLE.SUPER_ADMIN) return true;
  return session.access.branchScope.branchIds.includes(branchId);
}

/**
 * Gate for /admin/**: requireAdmin but only for a restricted role set.
 * Defaults to the dashboard roles (super_admin/admin/accountant). Throws a
 * redirect to /login for non-authorized roles.
 */
export async function requireRole(
  allowed?: readonly Role[]
): Promise<AdminUser> {
  const session = await requireAdmin();
  if (allowed && !(allowed as readonly string[]).includes(session.profile.role)) {
    redirect("/login");
  }
  return session;
}

/** Gate restricted to active super admins (user management, counters...). */
export async function requireSuperAdmin(): Promise<AdminUser> {
  const session = await requireRole([ROLE.SUPER_ADMIN]);
  return session;
}

/** Gate restricted to super_admin + admin (reports, operational dashboards). */
export async function requireOperational(): Promise<AdminUser> {
  return requireRole([ROLE.SUPER_ADMIN, ROLE.ADMIN]);
}

/** Gate restricted to super_admin + admin + accountant (financial screens). */
export async function requireFinancial(): Promise<AdminUser> {
  return requireRole([ROLE.SUPER_ADMIN, ROLE.ADMIN, ROLE.ACCOUNTANT]);
}

export async function redirectIfAuthenticated(): Promise<void> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const profile = await getProfileByUserId(user.id);
  const state = await pendingLoginState(user.id);

  if (state === "pending") redirect("/verify");
  if (profile && canAccessDashboard(profile.role)) redirect("/admin");
  if (profile && isBranchEmployee(profile.role)) redirect("/branch");

  await supabase.auth.signOut();
  redirect("/login");
}

/** Verify page: must have an active session heading to a pending 2FA. */
export async function requirePendingVerification(): Promise<{ email: string }> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const profile = await getProfileByUserId(user.id);
  if (!profile || !canLogin(profile.role)) {
    await supabase.auth.signOut();
    redirect("/login");
  }

  if ((await pendingLoginState(user.id)) === "none") {
    redirect(isBranchEmployee(profile.role) ? "/branch" : "/admin");
  }

  return { email: user.email ?? "" };
}

export type BranchEmployeeRow = {
  id: string;
  matricule: string;
  name: string;
  is_active: boolean;
};

export type BranchUserSession = {
  user: { id: string; email?: string | null };
  profile: { id: string; role: Role; full_name: string };
  branch: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    cash_balance: number;
    is_active: boolean;
    timezone: string | null;
  } | null;
  employees: BranchEmployeeRow[];
};

/**
 * Gate for `/branch/**`: authenticated branch_employee with no pending 2FA
 * and an assigned (non-deleted) branch.
 */
export async function requireBranch(): Promise<BranchUserSession> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const profile = await getProfileByUserId(user.id);
  if (!profile) {
    await supabase.auth.signOut();
    redirect("/login");
  }

  if (canAccessDashboard(profile.role)) redirect("/admin");
  if (!isBranchEmployee(profile.role)) {
    await supabase.auth.signOut();
    redirect("/login");
  }

  const state = await pendingLoginState(user.id);
  if (state === "pending") redirect("/verify");
  if (state === "expired") {
    await supabase.auth.signOut();
    redirect("/login");
  }

  const { data: access } = await supabase
    .from("branch_user_access")
    .select("branch_id")
    .eq("user_id", user.id)
    .maybeSingle();

  let branch: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    cash_balance: number;
    is_active: boolean;
    timezone: string | null;
  } | null = null;
  let employees: BranchEmployeeRow[] = [];

  if (access) {
    const { data: branchRow } = await supabase
      .from("branches")
      .select("id, name, email, phone, cash_balance, is_active, timezone")
      .eq("id", access.branch_id)
      .is("deleted_at", null)
      .maybeSingle();
    if (branchRow) {
      branch = {
        ...branchRow,
        cash_balance: branchRow.cash_balance ?? 0,
      };
    }
    if (branch) {
      const { data: crew } = await supabase
        .from("employees")
        .select("id, matricule, name, is_active")
        .eq("branch_id", branch.id)
        .order("name", { ascending: true });
      employees = crew ?? [];
    }
  }
  return {
    user: { id: user.id, email: user.email },
    profile,
    branch,
    employees,
  };
}