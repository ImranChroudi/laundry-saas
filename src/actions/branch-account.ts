"use server";

import { clerkClient } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

import {
  provisionBranchLogin,
  type BranchLoginFailure,
} from "@/lib/auth/branch-login";
import { isClerkPasswordPolicyError } from "@/lib/clerk/errors";
import { getSessionProfile } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import { getDict } from "@/lib/i18n/get-dictionary";
import type { Dict } from "@/lib/i18n/dictionaries";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { branchUserPasswordSchema } from "@/lib/validators/branch-account";

type BranchAccountResult =
  | { ok: true }
  | { ok: false; error: string };

function branchLoginError(dict: Dict, reason: BranchLoginFailure): string {
  switch (reason) {
    case "password_policy":
      return dict.validation.passwordPolicy;
    case "email_taken":
      return dict.branchDetail.emailTaken;
    default:
      return dict.branchDetail.genericError;
  }
}

/**
 * Branch logins are sensitive: creating/resetting a branch account changes
 * who can authenticate against a branch's email. Restricted to super admins.
 */
async function checkSuperAdmin(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const dict = await getDict();
  const session = await getSessionProfile();
  if (!session || session.profile.role !== ROLE.SUPER_ADMIN) {
    return { ok: false, error: dict.branchDetail.notAuthorized };
  }
  return { ok: true };
}

/**
 * Create (or repair) the Clerk user + profile row for a branch, then grant the
 * branch access. One branch login per branch e-mail.
 */
export async function createBranchUserAction(
  input: unknown
): Promise<BranchAccountResult> {
  const dict = await getDict();
  const auth = await checkSuperAdmin();
  if (!auth.ok) return auth;

  const parsed = branchUserPasswordSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const session = await getSessionProfile();
  if (!session) return { ok: false, error: dict.branchDetail.notAuthorized };

  const result = await provisionBranchLogin({
    organizationId: session.profile.organization_id,
    branchId: parsed.data.branch_id,
    password: parsed.data.password,
  });

  if (!result.ok) {
    return { ok: false, error: branchLoginError(dict, result.reason) };
  }

  revalidatePath(`/admin/branches/${parsed.data.branch_id}`);
  return { ok: true };
}

export async function resetBranchUserPasswordAction(
  input: unknown
): Promise<BranchAccountResult> {
  const dict = await getDict();
  const auth = await checkSuperAdmin();
  if (!auth.ok) return auth;

  const parsed = branchUserPasswordSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();
  const { data: userRow } = await supabase
    .from("branch_user_access")
    .select("user_id")
    .eq("branch_id", parsed.data.branch_id)
    .maybeSingle();

  if (!userRow) {
    return { ok: false, error: dict.branchDetail.noAccountToReset };
  }

  const service = createServiceClient();
  const { data: profile } = await service
    .from("profiles")
    .select("clerk_id")
    .eq("id", userRow.user_id)
    .maybeSingle();

  if (!profile?.clerk_id) {
    return { ok: false, error: dict.branchDetail.noAccountToReset };
  }

  const client = await clerkClient();
  try {
    await client.users.updateUser(profile.clerk_id, {
      password: parsed.data.password,
    });
  } catch (error) {
    console.error("[branch-account] password reset failed:", error);
    if (isClerkPasswordPolicyError(error)) {
      return { ok: false, error: dict.validation.passwordPolicy };
    }
    return { ok: false, error: dict.branchDetail.genericError };
  }

  revalidatePath(`/admin/branches/${parsed.data.branch_id}`);
  return { ok: true };
}
