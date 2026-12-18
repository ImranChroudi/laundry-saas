import "server-only";

import { auth, currentUser } from "@clerk/nextjs/server";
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
import { getSupabase } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  evaluateBillingState,
  type BillingEvaluation,
  type BillingOrgLike,
} from "@/lib/billing/state";
import type { Database } from "@/types/database";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

/** Columns + the tenant billing state used to gate access. */
const PROFILE_SELECT =
  "*, organizations(subscription_status, trial_ends_at, current_period_start, current_period_end, grace_ends_at, pending_plan_id, pending_plan_effective_at)";

type ProfileWithOrganization = ProfileRow & { organizations?: unknown };

function organizationBillingRow(
  profile: ProfileWithOrganization
): BillingOrgLike | null {
  const organization = profile.organizations;
  const record = Array.isArray(organization) ? organization[0] : organization;
  if (!record || typeof record !== "object") return null;
  const row = record as Record<string, unknown>;
  const text = (value: unknown) =>
    typeof value === "string" ? value : undefined;
  return {
    subscription_status: text(row.subscription_status),
    trial_ends_at: text(row.trial_ends_at) ?? null,
    current_period_start: text(row.current_period_start) ?? null,
    current_period_end: text(row.current_period_end) ?? null,
    grace_ends_at: text(row.grace_ends_at) ?? null,
    pending_plan_id: text(row.pending_plan_id) ?? null,
    pending_plan_effective_at: text(row.pending_plan_effective_at) ?? null,
  };
}

/** Evaluate the tenant billing state embedded in a resolved profile. */
export function getProfileBillingEvaluation(
  profile: ProfileRow & { organizations?: unknown },
  now: Date = new Date()
): BillingEvaluation {
  const org = organizationBillingRow(profile);
  return evaluateBillingState(org ?? { subscription_status: null }, now);
}

function organizationBlockedLog(profile: ProfileWithOrganization): void {
  console.warn(
    `[auth] organization ${profile.organization_id} is blocked by billing; non-billing access denied.`
  );
}

/**
 * A Clerk session resolved to the application's `profiles` row.
 * `profile.id` is the application identity used by every FK in the schema;
 * it is NOT the Clerk user id (that lives in `profile.clerk_id`).
 */
export type SessionProfile = {
  clerkUserId: string;
  email: string | null;
  profile: ProfileRow;
};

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
    organization_id: string;
  };
  /** Branch scope this admin may operate with (mirrors SQL has_branch_access). */
  access: AdminAccess;
  /** Derived onboarding/trial/grace/blocked state of the tenant. */
  billing: BillingEvaluation;
};

// ── Session → profile resolution ─────────────────────────────────────────────

type LookupError = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

const LOOKUP_ATTEMPTS = 3;

/**
 * Supabase/PostgREST can fail with a network or gateway error whose body is an
 * empty JSON object (`{}`). That carries no code/message, so retrying is the
 * only way to tell a blip apart from a real failure. Query errors (invalid
 * column, RLS, missing key) are reported immediately.
 */
function isTransientLookupError(error: LookupError): boolean {
  if (!error.code && !error.message && !error.details) return true;
  if (error.code === "PGRST000") return true; // PostgREST cannot reach the DB
  return /fetch failed|abort|timeout|network|econn|etimedout|enotfound|eai_again|socket/i.test(
    `${error.message ?? ""} ${error.details ?? ""}`
  );
}

function logLookupError(label: string, error: LookupError): void {
  console.error(`[auth] ${label} failed:`, {
    code: error.code || "(none)",
    message: error.message || "(none)",
    details: error.details || "(none)",
    hint: error.hint || "(none)",
  });
}

/** Run a profile lookup, retrying only transient transport failures. */
async function lookupProfile<T>(
  run: () => PromiseLike<{ data: T; error: LookupError | null }>
): Promise<{ data: T | null; error: LookupError | null }> {
  let lastError: LookupError | null = null;

  for (let attempt = 0; attempt < LOOKUP_ATTEMPTS; attempt++) {
    const { data, error } = await run();
    if (!error) return { data, error: null };

    lastError = error;
    if (!isTransientLookupError(error) || attempt === LOOKUP_ATTEMPTS - 1) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 150 * 2 ** attempt));
  }

  return { data: null, error: lastError };
}

/**
 * Resolve the signed-in Clerk user to a `profiles` row.
 *
 * Uses the service-role client on purpose: the very first lookup happens
 * before `profiles.clerk_id` is set, so the RLS helper `current_profile_id()`
 * cannot resolve the user yet. Once linked, later requests resolve through the
 * normal (RLS-scoped) client.
 *
 * A profile is only linked automatically when an administrator pre-provisioned
 * it with the same e-mail address. Clerk sign-ups therefore cannot grant
 * themselves access.
 */
export async function getSessionProfile(): Promise<SessionProfile | null> {
  const session = await resolveSessionProfile();
  if (!session) return null;
  if (session.profile.role === ROLE.SUPER_ADMIN) return session;
  const billing = getProfileBillingEvaluation(session.profile);
  if (billing.isBlocked) {
    organizationBlockedLog(session.profile);
    return null;
  }
  return session;
}

/**
 * Resolve the Clerk identity to a profile without applying the billing gate.
 * Used by guards that need to show a blocked/grace screen or allow the admin
 * to reach the billing page and pay.
 */
export async function resolveSessionProfile(): Promise<SessionProfile | null> {
  const { userId } = await auth();
  if (!userId) return null;
  return resolveProfileForClerkUser(userId);
}

async function resolveProfileForClerkUser(
  clerkUserId: string
): Promise<SessionProfile | null> {
  const service = createServiceClient();

  const { data: linked, error: linkedError } = await lookupProfile(() =>
    service
      .from("profiles")
      .select(PROFILE_SELECT)
      .eq("clerk_id", clerkUserId)
      .maybeSingle()
  );

  if (linkedError) {
    logLookupError("profile lookup by clerk_id", linkedError);
    return null;
  }
  if (linked) {
    return { clerkUserId, email: linked.email, profile: linked };
  }

  // First sign-in: link a pre-provisioned profile by e-mail.
  const user = await currentUser();
  const email =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses?.[0]?.emailAddress ??
    null;
  if (!email) return null;

  const pattern = email.replace(/[\\%_]/g, (char) => `\\${char}`);
  const { data: byEmailRows, error: emailError } = await lookupProfile(() =>
    service
      .from("profiles")
      .select(PROFILE_SELECT)
      .is("clerk_id", null)
      .ilike("email", pattern)
      .limit(2)
  );

  if (emailError) {
    logLookupError("profile lookup by email", emailError);
    return null;
  }

  // Only auto-link an unambiguous match. The same e-mail can legitimately
  // exist in two organizations, and silently picking one would cross tenants;
  // an administrator must set `clerk_id` explicitly in that case.
  if (!byEmailRows || byEmailRows.length !== 1) {
    if (byEmailRows && byEmailRows.length > 1) {
      console.error(
        "[auth] refusing to auto-link: e-mail matches multiple profiles:",
        email
      );
    }
    return null;
  }

  const byEmail = byEmailRows[0];

  const { data: updated, error: linkError } = await service
    .from("profiles")
    .update({ clerk_id: clerkUserId, email })
    .eq("id", byEmail.id)
    .select(PROFILE_SELECT)
    .single();

  if (linkError) {
    console.error("[auth] failed to link Clerk user to profile:", linkError);
    return null;
  }

  return { clerkUserId, email, profile: updated };
}

// ── Admin guards ─────────────────────────────────────────────────────────────

/**
 * Gate for all /admin/**: authenticated + authorized role + active billing.
 * A blocked tenant may only reach `/admin/billing` to pay, so callers pass
 * `allowBillingBlocked` only from the billing page/actions.
 */
export async function requireAdmin(options?: {
  allowBillingBlocked?: boolean;
}): Promise<AdminUser> {
  const session = await resolveSessionProfile();
  if (!session) redirect("/login");

  const { profile } = session;
  if (!profile.is_active || !canAccessDashboard(profile.role)) {
    redirect("/login?error=no_access");
  }

  const billing = getProfileBillingEvaluation(profile);
  if (
    profile.role !== ROLE.SUPER_ADMIN &&
    billing.isBlocked &&
    !options?.allowBillingBlocked
  ) {
    organizationBlockedLog(profile);
    redirect("/admin/billing?blocked=1");
  }

  const access = await buildAdminAccess(profile);

  return {
    user: { id: profile.id, email: session.email },
    profile: {
      id: profile.id,
      role: profile.role,
      full_name: profile.full_name,
      is_active: profile.is_active,
      organization_id: profile.organization_id,
    },
    access,
    billing,
  };
}

/** Fetch the admin's granted branch scope for action guards. */
export async function buildAdminAccess(profile: {
  id: string;
  role: Role;
}): Promise<AdminAccess> {
  const supabase = await getSupabase();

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
 * Defaults to the dashboard roles (super_admin/admin/accountant).
 */
export async function requireRole(
  allowed?: readonly Role[]
): Promise<AdminUser> {
  const session = await requireAdmin();
  if (allowed && !(allowed as readonly string[]).includes(session.profile.role)) {
    redirect("/login?error=no_access");
  }
  return session;
}

/** Gate restricted to active super admins (e.g. user management). */
export async function requireSuperAdmin(): Promise<AdminUser> {
  return requireRole([ROLE.SUPER_ADMIN]);
}

/**
 * Gate for the `/super-admin/**` section.
 * Non-super-admins are sent to their own dashboard instead of the login
 * "no access" screen (they are valid users, just in the wrong area).
 */
export async function requireSuperAdminArea(): Promise<AdminUser> {
  const session = await requireAdmin();
  if (session.profile.role !== ROLE.SUPER_ADMIN) redirect("/admin");
  return session;
}

/** Canonical home path for a signed-in role (used after login/redirects). */
export function roleHomePath(role: Role): "/super-admin" | "/admin" | "/branch" {
  if (role === ROLE.SUPER_ADMIN) return "/super-admin";
  if (canAccessDashboard(role)) return "/admin";
  return "/branch";
}

/** Gate restricted to super_admin + admin (reports, operational dashboards). */
export async function requireOperational(): Promise<AdminUser> {
  return requireRole([ROLE.SUPER_ADMIN, ROLE.ADMIN]);
}

/** Gate restricted to super_admin + admin + accountant (financial screens). */
export async function requireFinancial(): Promise<AdminUser> {
  return requireRole([ROLE.SUPER_ADMIN, ROLE.ADMIN, ROLE.ACCOUNTANT]);
}

// ── Public / auth pages ──────────────────────────────────────────────────────

export type AuthRedirectState = "anonymous" | "no_access";

/**
 * Used by public auth pages. Returns:
 *   * "anonymous" — no Clerk session, render the sign-in UI.
 *   * "no_access" — signed in but the profile is inactive / not allowed to log
 *     in: render a sign-out prompt.
 * A valid session never returns; it redirects to the role's home. A signed-in
 * user without any profile is sent to `/onboarding` to create an organization.
 */
export async function redirectIfAuthenticated(): Promise<AuthRedirectState> {
  const { userId } = await auth();
  if (!userId) return "anonymous";

  const session = await resolveSessionProfile();
  if (!session) redirect("/onboarding");

  if (!session.profile.is_active || !canLogin(session.profile.role)) {
    return "no_access";
  }

  if (session.profile.role !== ROLE.SUPER_ADMIN) {
    const billing = getProfileBillingEvaluation(session.profile);
    if (billing.isBlocked) {
      organizationBlockedLog(session.profile);
      // Admins can still pay from the billing page; branch staff get the
      // dedicated blocked screen instead of the onboarding redirect bug.
      redirect(
        canAccessDashboard(session.profile.role)
          ? "/admin/billing?blocked=1"
          : "/billing-blocked"
      );
    }
  }

  redirect(roleHomePath(session.profile.role));
}

// ── Branch employee guard ────────────────────────────────────────────────────

export type BranchEmployeeRow = {
  id: string;
  matricule: string;
  name: string;
  is_active: boolean;
};

export type BranchUserSession = {
  user: { id: string; email?: string | null };
  profile: {
    id: string;
    role: Role;
    full_name: string;
    organization_id: string;
  };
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
  /** Derived trial/grace/blocked state of the branch's organization. */
  billing: BillingEvaluation;
};

/**
 * Gate for `/branch/**`: authenticated branch_employee with an assigned
 * (non-deleted) branch. After the 5-day grace the whole organization is
 * blocked and branch staff are sent to the blocked screen.
 */
export async function requireBranch(): Promise<BranchUserSession> {
  const session = await resolveSessionProfile();
  if (!session) redirect("/login");

  const { profile } = session;
  if (!profile.is_active) redirect("/login?error=no_access");
  if (canAccessDashboard(profile.role)) redirect(roleHomePath(profile.role));
  if (!isBranchEmployee(profile.role)) redirect("/login?error=no_access");

  const billing = getProfileBillingEvaluation(profile);
  if (billing.isBlocked) {
    organizationBlockedLog(profile);
    redirect("/billing-blocked");
  }

  const supabase = await getSupabase();

  const { data: access } = await supabase
    .from("branch_user_access")
    .select("branch_id")
    .eq("user_id", profile.id)
    .maybeSingle();

  const branchId = access?.branch_id ?? profile.branch_id ?? null;

  let branch: BranchUserSession["branch"] = null;
  let employees: BranchEmployeeRow[] = [];

  if (branchId) {
    const { data: branchRow } = await supabase
      .from("branches")
      .select("id, name, email, phone, cash_balance, is_active, timezone")
      .eq("id", branchId)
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
    user: { id: profile.id, email: session.email },
    profile,
    branch,
    employees,
    billing,
  };
}
