"use server";

import { revalidatePath } from "next/cache";

import { buildAdminAccess, canAccessBranch, getProfileByUserId } from "@/lib/auth/guard";
import { canOperate } from "@/lib/auth/roles";
import { getDict } from "@/lib/i18n/get-dictionary";
import type { Dict } from "@/lib/i18n/dictionaries";
import { createClient } from "@/lib/supabase/server";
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
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: dict.branches.notAuthorized };

  const profile = await getProfileByUserId(user.id);
  if (!profile || !canOperate(profile.role)) {
    return { ok: false, error: dict.branches.notAuthorized };
  }
  return { ok: true };
}

function mapInsertError(dict: Dict, message: string): string {
  if (/branches_email_active_uq/.test(message)) return dict.branches.emailTaken;
  if (/branches_phone_active_uq/.test(message)) return dict.branches.phoneTaken;
  return dict.branches.genericError;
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
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: dict.branches.notAuthorized };

  const profile = await getProfileByUserId(user.id);
  if (!profile || !canOperate(profile.role)) {
    return { ok: false, error: dict.branches.notAuthorized };
  }

  const access = await buildAdminAccess(profile);
  if (!canAccessBranch({ user: { id: user.id }, profile, access }, branchId)) {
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

  const supabase = await createClient();

  // Insert branch first
  const { data: branch, error: branchError } = await supabase
    .from("branches")
    .insert({
      name: parsed.data.name,
      email: parsed.data.email.toLowerCase(),
      phone: parsed.data.phone?.trim() ? parsed.data.phone.trim() : null,
      is_active: true,
    })
    .select("id")
    .single();

  if (branchError || !branch) {
    return { ok: false, error: mapInsertError(dict, branchError?.message ?? dict.branches.genericError) };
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

  const supabase = await createClient();
  const { error } = await supabase
    .from("branches")
    .update({
      name: parsed.data.name,
      email: parsed.data.email.toLowerCase(),
      phone: parsed.data.phone?.trim() ? parsed.data.phone.trim() : null,
      is_active: parsed.data.is_active,
    })
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, error: mapInsertError(dict, error.message) };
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

  const supabase = await createClient();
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

  const supabase = await createClient();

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

  // Get branch user from branch_user_access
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

  // Delete associated auth user if exists
  if (branchAccess?.user_id) {
    await service.auth.admin.deleteUser(branchAccess.user_id).catch(() => undefined);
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

  const supabase = await createClient();
  const { error } = await supabase
    .from("branches")
    .update({ deleted_at: null })
    .eq("id", parsed.data.id);

  if (error) return { ok: false, error: dict.branches.genericError };

  revalidatePath("/admin/branches");
  return { ok: true };
}