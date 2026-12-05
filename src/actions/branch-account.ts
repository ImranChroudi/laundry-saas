"use server";

import { clerkClient } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

import { isClerkEmailTakenError, isClerkPasswordPolicyError } from "@/lib/clerk/errors";
import { getSessionProfile } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { branchUserPasswordSchema } from "@/lib/validators/branch-account";

type BranchAccountResult =
  | { ok: true }
  | { ok: false; error: string };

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

  const supabase = await createClient();
  const { data: branch } = await supabase
    .from("branches")
    .select("id, name, email")
    .eq("id", parsed.data.branch_id)
    .maybeSingle();
  if (!branch) return { ok: false, error: dict.branchDetail.genericError };

  const session = await getSessionProfile();
  if (!session) return { ok: false, error: dict.branchDetail.notAuthorized };

  const email = branch.email.toLowerCase();
  const client = await clerkClient();
  const service = createServiceClient();

  // ── 1. Resolve or create the Clerk user ──
  let clerkUserId: string;
  let createdNewUser = false;

  const existing = await client.users.getUserList({ emailAddress: [email] });
  const existingUser = existing.data[0];

  // Never let a branch login take over an existing admin/accountant identity
  // or a profile from another tenant.
  const { data: linkedProfile } = existingUser
    ? await service
        .from("profiles")
        .select("id, role, organization_id")
        .eq("clerk_id", existingUser.id)
        .maybeSingle()
    : { data: null };

  if (
    linkedProfile &&
    (linkedProfile.role !== ROLE.BRANCH_EMPLOYEE ||
      linkedProfile.organization_id !== session.profile.organization_id)
  ) {
    return { ok: false, error: dict.branchDetail.genericError };
  }

  const { data: emailProfile } = linkedProfile
    ? { data: null }
    : await service
        .from("profiles")
        .select("id, role")
        .eq("organization_id", session.profile.organization_id)
        .ilike("email", email)
        .limit(1)
        .maybeSingle();

  if (emailProfile && emailProfile.role !== ROLE.BRANCH_EMPLOYEE) {
    return { ok: false, error: dict.branchDetail.genericError };
  }

  try {
    if (existingUser) {
      await client.users.updateUser(existingUser.id, {
        password: parsed.data.password,
        firstName: branch.name,
      });
      clerkUserId = existingUser.id;
    } else {
      const created = await client.users.createUser({
        emailAddress: [email],
        password: parsed.data.password,
        firstName: branch.name,
      });
      clerkUserId = created.id;
      createdNewUser = true;
    }
  } catch (error) {
    console.error("[branch-account] Clerk user provisioning failed:", error);
    if (isClerkPasswordPolicyError(error)) {
      return { ok: false, error: dict.validation.passwordPolicy };
    }
    if (isClerkEmailTakenError(error)) {
      return { ok: false, error: dict.branchDetail.emailTaken };
    }
    return { ok: false, error: dict.branchDetail.genericError };
  }

  // Make sure a previously disabled login can authenticate again.
  await client.users.unbanUser(clerkUserId).catch(() => undefined);

  // ── 2. Create/repair the profile row ──
  const existingProfileId = linkedProfile?.id ?? emailProfile?.id ?? null;

  let profileId: string;
  if (existingProfileId) {
    const { error: updateError } = await service
      .from("profiles")
      .update({
        full_name: branch.name,
        role: ROLE.BRANCH_EMPLOYEE,
        is_active: true,
        clerk_id: clerkUserId,
        email,
        branch_id: branch.id,
      })
      .eq("id", existingProfileId);
    if (updateError) {
      if (createdNewUser) {
        await client.users.deleteUser(clerkUserId).catch(() => undefined);
      }
      return { ok: false, error: dict.branchDetail.genericError };
    }
    profileId = existingProfileId;
  } else {
    const { data: createdProfile, error: profileError } = await service
      .from("profiles")
      .insert({
        organization_id: session.profile.organization_id,
        full_name: branch.name,
        role: ROLE.BRANCH_EMPLOYEE,
        is_active: true,
        clerk_id: clerkUserId,
        email,
        branch_id: branch.id,
      })
      .select("id")
      .single();
    if (profileError || !createdProfile) {
      if (createdNewUser) {
        await client.users.deleteUser(clerkUserId).catch(() => undefined);
      }
      return { ok: false, error: dict.branchDetail.genericError };
    }
    profileId = createdProfile.id;
  }

  // ── 3. Re-point the branch access row at the profile ──
  const { error: deleteAccessError } = await service
    .from("branch_user_access")
    .delete()
    .eq("branch_id", branch.id);
  if (deleteAccessError) {
    return { ok: false, error: dict.branchDetail.genericError };
  }

  const { error: accessError } = await service
    .from("branch_user_access")
    .insert({ branch_id: branch.id, user_id: profileId });

  if (accessError) {
    if (createdNewUser) {
      await client.users.deleteUser(clerkUserId).catch(() => undefined);
    }
    return { ok: false, error: dict.branchDetail.genericError };
  }

  revalidatePath(`/admin/branches/${branch.id}`);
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
