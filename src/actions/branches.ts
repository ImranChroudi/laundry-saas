"use server";

import { revalidatePath } from "next/cache";

import { clerkClient } from "@clerk/nextjs/server";

import {
  buildAdminAccess,
  canAccessBranch,
  getProfileBillingEvaluation,
  getSessionProfile,
  type AdminUser,
} from "@/lib/auth/guard";
import {
  provisionBranchLogin,
  updateBranchLoginEmail,
  type BranchLoginFailure,
} from "@/lib/auth/branch-login";
import { canOperate } from "@/lib/auth/roles";
import { getDict } from "@/lib/i18n/get-dictionary";
import type { Dict } from "@/lib/i18n/dictionaries";
import { parseMapCoords } from "@/lib/maps";
import { getSupabase } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  branchIdSchema,
  createBranchSchema,
  setBranchActiveSchema,
  updateBranchSchema,
} from "@/lib/validators/branches";

type BranchActionResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Re-auth + role check for every mutation. The RLS policies for `branches`
 * also protect the rows themselves, but the action must never trust the UI:
 * verify the caller is an authenticated admin (super_admin / admin).
 */
async function checkAdmin(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const dict = await getDict();
  const session = await getSessionProfile();
  if (!session || !canOperate(session.profile.role)) {
    return { ok: false, error: dict.branches.notAuthorized };
  }
  return { ok: true };
}

function mapInsertError(dict: Dict, message: string): string {
  if (/branches_email_active_uq/.test(message)) return dict.branches.emailTaken;
  if (/branches_phone_active_uq/.test(message)) return dict.branches.phoneTaken;
  return dict.branches.genericError;
}

function mapLoginError(dict: Dict, reason: BranchLoginFailure): string {
  switch (reason) {
    case "password_policy":
      return dict.validation.passwordPolicy;
    case "email_taken":
      return dict.branches.emailTaken;
    default:
      return dict.branches.genericError;
  }
}

/**
 * Re-auth + role check + branch-scope guard, preventing a limited admin from
 * editing/activating/deleting/restoring a branch outside their granted scope
 * (super_admin is global). The RLS policies protect the rows too, but the
 * action must never trust the UI or a hand-crafted request.
 */
async function requireBranchAccess(
  branchId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const dict = await getDict();
  const session = await getSessionProfile();
  if (!session || !canOperate(session.profile.role)) {
    return { ok: false, error: dict.branches.notAuthorized };
  }

  const access = await buildAdminAccess(session.profile);
  const admin: AdminUser = {
    user: { id: session.profile.id, email: session.email },
    profile: {
      id: session.profile.id,
      role: session.profile.role,
      full_name: session.profile.full_name,
      is_active: session.profile.is_active,
      organization_id: session.profile.organization_id,
    },
    access,
    billing: getProfileBillingEvaluation(session.profile),
  };
  if (!canAccessBranch(admin, branchId)) {
    return { ok: false, error: dict.branches.notAuthorized };
  }
  return { ok: true };
}

// ── Create branch ────────────────────────────────────────────────────────────

export async function createBranchAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = createBranchSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const session = await getSessionProfile();
  if (!session) return { ok: false, error: dict.branches.notAuthorized };

  // Branch creation runs through the service client on purpose:
  //  * the INSERT policy evaluates `can_write_table(new_branch_id, ...)`,
  //    which can never be true for a branch that does not exist yet;
  //  * granting the creator access to the new branch is the same
  //    chicken-and-egg problem on `branch_user_access`.
  // The action has already authenticated the caller and pins the row to the
  // caller's own organization, so RLS is not the guard here.
  const service = createServiceClient();
  const coords = parseMapCoords(parsed.data.mapUrl);

  // Insert branch first
  const { data: branch, error: branchError } = await service
    .from("branches")
    .insert({
      organization_id: session.profile.organization_id,
      name: parsed.data.name,
      email: parsed.data.email.toLowerCase(),
      phone: parsed.data.phone?.trim() ? parsed.data.phone.trim() : null,
      address: parsed.data.address?.trim() ? parsed.data.address.trim() : null,
      map_url: parsed.data.mapUrl?.trim() ? parsed.data.mapUrl.trim() : null,
      latitude: coords?.lat ?? null,
      longitude: coords?.lng ?? null,
      is_active: true,
    })
    .select("id")
    .single();

  if (branchError || !branch) {
    return { ok: false, error: mapInsertError(dict, branchError?.message ?? dict.branches.genericError) };
  }

  // The branch and its login are created together: the password entered in the
  // "add branch" dialog provisions the Clerk user immediately. If that fails,
  // roll the branch back so no branch is left without a way to sign in.
  const login = await provisionBranchLogin({
    organizationId: session.profile.organization_id,
    branchId: branch.id,
    password: parsed.data.password,
  });

  if (!login.ok) {
    console.warn("[branches] branch login provisioning failed, rolling back", {
      branchId: branch.id,
      reason: login.reason,
    });
    await service.from("branch_user_access").delete().eq("branch_id", branch.id);
    await service.from("branches").delete().eq("id", branch.id);
    return { ok: false, error: mapLoginError(dict, login.reason) };
  }

  // The creator must be able to operate the branch immediately (self-service
  // organizations have no super admin to assign access afterwards).
  const { error: accessError } = await service
    .from("branch_user_access")
    .insert({ branch_id: branch.id, user_id: session.profile.id });

  if (accessError) {
    console.error("[branches] failed to grant creator branch access:", accessError);
  }

  if (!session.profile.branch_id) {
    await service
      .from("profiles")
      .update({ branch_id: branch.id })
      .eq("id", session.profile.id);
  }

  revalidatePath("/admin/branches");
  return { ok: true };
}

// ── Edit branch ──────────────────────────────────────────────────────────────

export async function updateBranchAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = updateBranchSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const access = await requireBranchAccess(parsed.data.id);
  if (!access.ok) return access;

  const supabase = await getSupabase();
  const coords = parseMapCoords(parsed.data.mapUrl);

  const { data: current } = await supabase
    .from("branches")
    .select("email, organization_id")
    .eq("id", parsed.data.id)
    .maybeSingle();

  const { error } = await supabase
    .from("branches")
    .update({
      name: parsed.data.name,
      email: parsed.data.email.toLowerCase(),
      phone: parsed.data.phone?.trim() ? parsed.data.phone.trim() : null,
      address: parsed.data.address?.trim() ? parsed.data.address.trim() : null,
      map_url: parsed.data.mapUrl?.trim() ? parsed.data.mapUrl.trim() : null,
      latitude: coords?.lat ?? null,
      longitude: coords?.lng ?? null,
      is_active: parsed.data.is_active,
    })
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, error: mapInsertError(dict, error.message) };
  }

  // The branch e-mail is also the Clerk login identifier. When it changes we
  // must update the Clerk user + profile, otherwise the branch can no longer
  // sign in with the new address.
  if (
    current &&
    current.email.toLowerCase() !== parsed.data.email.toLowerCase()
  ) {
    const sync = await updateBranchLoginEmail({
      organizationId: current.organization_id,
      branchId: parsed.data.id,
      email: parsed.data.email,
    });

    if (!sync.ok) {
      // Roll the branch e-mail back so the table and Clerk never diverge.
      await supabase
        .from("branches")
        .update({ email: current.email })
        .eq("id", parsed.data.id);
      return { ok: false, error: mapLoginError(dict, sync.reason) };
    }
  }

  revalidatePath("/admin/branches");
  return { ok: true };
}

// ── Activate / deactivate ────────────────────────────────────────────────────

export async function setBranchActiveAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = setBranchActiveSchema().safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branches.genericError };

  const access = await requireBranchAccess(parsed.data.id);
  if (!access.ok) return access;

  const supabase = await getSupabase();
  const { error } = await supabase
    .from("branches")
    .update({ is_active: parsed.data.active })
    .eq("id", parsed.data.id);

  if (error) return { ok: false, error: dict.branches.genericError };

  revalidatePath("/admin/branches");
  return { ok: true };
}

// ── Soft delete / restore ────────────────────────────────────────────────────

export async function softDeleteBranchAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = branchIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branches.genericError };

  const access = await requireBranchAccess(parsed.data.id);
  if (!access.ok) return access;

  const supabase = await getSupabase();

  // Check if branch has any orders
  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("id")
    .eq("branch_id", parsed.data.id)
    .limit(1);

  if (ordersError) return { ok: false, error: dict.branches.genericError };

  // If branch has orders, just soft delete
  if (orders && orders.length > 0) {
    const { error } = await supabase
      .from("branches")
      .update({ deleted_at: new Date().toISOString(), is_active: false })
      .eq("id", parsed.data.id);

    if (error) return { ok: false, error: dict.branches.genericError };

    revalidatePath("/admin/branches");
    return { ok: true };
  }

  // No orders: hard delete branch and associated user
  const service = createServiceClient();

  // Get branch user from branch_user_access (user_id is profiles.id)
  const { data: branchAccess } = await service
    .from("branch_user_access")
    .select("user_id")
    .eq("branch_id", parsed.data.id)
    .maybeSingle();

  // Delete branch_user_access
  await service
    .from("branch_user_access")
    .delete()
    .eq("branch_id", parsed.data.id);

  // Delete branch
  const { error: branchError } = await service
    .from("branches")
    .delete()
    .eq("id", parsed.data.id);

  if (branchError) return { ok: false, error: dict.branches.genericError };

  // Delete the Clerk user (if any) and its profile row.
  if (branchAccess?.user_id) {
    const { data: profile } = await service
      .from("profiles")
      .select("clerk_id")
      .eq("id", branchAccess.user_id)
      .maybeSingle();

    if (profile?.clerk_id) {
      const client = await clerkClient();
      await client.users
        .deleteUser(profile.clerk_id)
        .catch(() => undefined);
    }

    await service
      .from("profiles")
      .delete()
      .eq("id", branchAccess.user_id);
  }

  revalidatePath("/admin/branches");
  return { ok: true };
}

export async function restoreBranchAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = branchIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branches.genericError };

  const access = await requireBranchAccess(parsed.data.id);
  if (!access.ok) return access;

  const supabase = await getSupabase();
  const { error } = await supabase
    .from("branches")
    .update({ deleted_at: null })
    .eq("id", parsed.data.id);

  if (error) return { ok: false, error: dict.branches.genericError };

  revalidatePath("/admin/branches");
  return { ok: true };
}