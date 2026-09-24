import { redirect } from "next/navigation";

import {
  canAccessDashboard,
  canLogin,
  hasPermission,
  isBranchEmployee,
  toBranchScope,
  type AdminPermissionKey,
  type BranchScope,
  type Role,
} from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

export type PendingLoginState = "pending" | "expired" | "none";

export type AdminAccess = {
  permissions: readonly string[];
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
  /** Permission keys + branch scope this admin may operate with. */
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

/** Fetch the admin's granted permission set + branch scope for action guards. */
async function buildAdminAccess(profile: {
  id: string;
  role: Role;
}): Promise<AdminAccess> {
  const supabase = await createClient();

  const [permissionsRow, accessRows] = await Promise.all([
    supabase
      .from("admin_permissions")
      .select("permissions")
      .eq("user_id", profile.id)
      .maybeSingle(),
    supabase
      .from("branch_user_access")
      .select("branch_id")
      .eq("user_id", profile.id),
  ]);

  return {
    permissions:
      (permissionsRow.data?.permissions as string[] | undefined) ?? [],
    branchScope: toBranchScope(
      profile.role,
      (accessRows.data ?? []).map((row) => row.branch_id)
    ),
  };
}

/**
 * Gate for /admin/**: same as requireAdmin but the returned `access` is
 * additionally filtered: an `admin` must hold EVERY listed permission key
 * (super_admin passes regardless of keys). Use inside admin sub-actions.
 */
export async function requireAdminPermissions(
  required: readonly AdminPermissionKey[]
): Promise<AdminUser> {
  const supabase = await createClient();
  const session = await requireAdmin();

  for (const key of required) {
    if (
      !canAccessDashboard(session.profile.role) ||
      !hasPermission(session.profile, session.access.permissions, key)
    ) {
      await supabase.auth.signOut();
      redirect("/login");
    }
  }
  return session;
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
      branch = branchRow;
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