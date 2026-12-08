import "server-only";

import { clerkClient } from "@clerk/nextjs/server";

import { ROLE } from "@/lib/auth/roles";
import {
  isClerkEmailTakenError,
  isClerkPasswordPolicyError,
} from "@/lib/clerk/errors";
import { createServiceClient } from "@/lib/supabase/service";

export type BranchLoginFailure = "password_policy" | "email_taken" | "generic";

export type BranchLoginResult =
  | { ok: true; profileId: string }
  | { ok: false; reason: BranchLoginFailure };

/**
 * Create (or repair) the Clerk user + profile row for a branch, then grant that
 * profile access to the branch. Shared by "add branch" (the login is created in
 * the same step) and the super-admin Account tab.
 *
 * The caller must already have authorized the change. The branch is re-checked
 * against `organizationId` here so a crafted request can never provision a
 * login for another tenant's branch.
 */
export async function provisionBranchLogin(input: {
  organizationId: string;
  branchId: string;
  password: string;
}): Promise<BranchLoginResult> {
  const service = createServiceClient();

  const { data: branch, error: branchError } = await service
    .from("branches")
    .select("id, name, email, organization_id")
    .eq("id", input.branchId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();

  if (branchError || !branch) {
    console.warn("[branch-login] branch not found for organization", {
      branchId: input.branchId,
      organizationId: input.organizationId,
    });
    return { ok: false, reason: "generic" };
  }

  const email = branch.email.toLowerCase();
  const client = await clerkClient();

  let clerkUserId: string | null = null;
  let createdNewUser = false;
  let createdProfileId: string | null = null;

  try {
    // ── 1. Resolve or create the Clerk user ──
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
        linkedProfile.organization_id !== input.organizationId)
    ) {
      console.warn(
        "[branch-login] refusing to take over a non-branch identity",
        {
          branchId: branch.id,
          profileId: linkedProfile.id,
          role: linkedProfile.role,
        }
      );
      return { ok: false, reason: "generic" };
    }

    const { data: emailProfile } = linkedProfile
      ? { data: null }
      : await service
          .from("profiles")
          .select("id, role")
          .eq("organization_id", input.organizationId)
          .ilike("email", email)
          .limit(1)
          .maybeSingle();

    if (emailProfile && emailProfile.role !== ROLE.BRANCH_EMPLOYEE) {
      console.warn(
        "[branch-login] e-mail already belongs to a non-branch profile",
        { branchId: branch.id, profileId: emailProfile.id }
      );
      return { ok: false, reason: "generic" };
    }

    if (existingUser) {
      await client.users.updateUser(existingUser.id, {
        password: input.password,
        firstName: branch.name,
      });
      clerkUserId = existingUser.id;
    } else {
      const created = await client.users.createUser({
        emailAddress: [email],
        password: input.password,
        firstName: branch.name,
      });
      clerkUserId = created.id;
      createdNewUser = true;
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
      if (updateError) throw updateError;
      profileId = existingProfileId;
    } else {
      const { data: createdProfile, error: profileError } = await service
        .from("profiles")
        .insert({
          organization_id: input.organizationId,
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
        throw profileError ?? new Error("profile insert failed");
      }
      profileId = createdProfile.id;
      createdProfileId = profileId;
    }

    // ── 3. Grant this branch login access ──
    // Upsert instead of deleting every row so an admin who created the branch
    // keeps their own `branch_user_access` row.
    const { error: accessError } = await service
      .from("branch_user_access")
      .upsert(
        { branch_id: branch.id, user_id: profileId },
        { onConflict: "branch_id,user_id" }
      );
    if (accessError) throw accessError;

    return { ok: true, profileId };
  } catch (error) {
    console.error("[branch-login] provisioning failed:", error);

    // Do not leave a half-created login behind.
    if (createdProfileId) {
      await service.from("profiles").delete().eq("id", createdProfileId);
    }
    if (createdNewUser && clerkUserId) {
      await client.users.deleteUser(clerkUserId).catch(() => undefined);
    }

    if (isClerkPasswordPolicyError(error)) {
      return { ok: false, reason: "password_policy" };
    }
    if (isClerkEmailTakenError(error)) {
      return { ok: false, reason: "email_taken" };
    }
    return { ok: false, reason: "generic" };
  }
}

/**
 * Keep a branch's Clerk login and profile in sync when its e-mail changes.
 *
 * The `branches.email` column is the login identifier, so editing it without
 * touching Clerk would leave the branch unable to sign in with the new address.
 * Returns `hadLogin: false` when the branch has no login yet (nothing to sync).
 */
export async function updateBranchLoginEmail(input: {
  organizationId: string;
  branchId: string;
  email: string;
}): Promise<
  | { ok: true; hadLogin: boolean }
  | { ok: false; reason: BranchLoginFailure }
> {
  const service = createServiceClient();
  const email = input.email.toLowerCase();

  // `branch_user_access` also contains admins; find the branch_employee profile.
  const { data: accessRows } = await service
    .from("branch_user_access")
    .select("user_id")
    .eq("branch_id", input.branchId);

  const userIds = (accessRows ?? []).map((row) => row.user_id);
  if (userIds.length === 0) return { ok: true, hadLogin: false };

  const { data: login } = await service
    .from("profiles")
    .select("id, clerk_id, email")
    .in("id", userIds)
    .eq("role", ROLE.BRANCH_EMPLOYEE)
    .eq("organization_id", input.organizationId)
    .limit(1)
    .maybeSingle();

  if (!login) return { ok: true, hadLogin: false };
  if (login.email?.toLowerCase() === email) return { ok: true, hadLogin: true };

  const client = await clerkClient();

  try {
    // Refuse an address already used by another Clerk identity (any tenant) or
    // by another profile in this organization.
    if (login.clerk_id) {
      const existing = await client.users.getUserList({ emailAddress: [email] });
      const conflict = existing.data.find(
        (user) =>
          user.id !== login.clerk_id &&
          user.emailAddresses.some(
            (entry) => entry.emailAddress.toLowerCase() === email
          )
      );
      if (conflict) return { ok: false, reason: "email_taken" };
    }

    const { data: profileConflict } = await service
      .from("profiles")
      .select("id")
      .eq("organization_id", input.organizationId)
      .ilike("email", email)
      .neq("id", login.id)
      .limit(1)
      .maybeSingle();
    if (profileConflict) return { ok: false, reason: "email_taken" };

    if (login.clerk_id) {
      await client.users.replaceUserEmailAddress(login.clerk_id, {
        emailAddress: email,
      });
    }

    const { error: profileError } = await service
      .from("profiles")
      .update({ email })
      .eq("id", login.id);
    if (profileError) throw profileError;

    return { ok: true, hadLogin: true };
  } catch (error) {
    console.error("[branch-login] e-mail sync failed:", error);

    // Best effort: put the Clerk address back if the profile update failed.
    if (login.clerk_id && login.email) {
      await client.users
        .replaceUserEmailAddress(login.clerk_id, {
          emailAddress: login.email.toLowerCase(),
        })
        .catch(() => undefined);
    }

    if (isClerkEmailTakenError(error)) {
      return { ok: false, reason: "email_taken" };
    }
    return { ok: false, reason: "generic" };
  }
}
