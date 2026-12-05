"use server";

import { clerkClient } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

import { isClerkEmailTakenError, isClerkPasswordPolicyError } from "@/lib/clerk/errors";
import { requireSuperAdmin, type AdminUser } from "@/lib/auth/guard";
import type { Dict } from "@/lib/i18n/dictionaries";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { Database } from "@/types/database";
import {
  createUserSchema,
  isManagedRole,
  setUserActiveSchema,
  updateUserSchema,
  userIdSchema,
  usersListSchema,
  type ManagedRole,
} from "@/lib/validators/users";

type UserRole = Database["public"]["Enums"]["user_role"];
type ProfileSettings = Database["public"]["Tables"]["profiles"]["Row"]["settings"];

export type UserRow = {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  deleted_at: string | null;
  last_login_at: string | null;
  created_at: string;
  branch_ids: string[];
};

type ActionResult = { ok: true } | { ok: false; error: string };
type UsersActionResult =
  | { ok: true; users: UserRow[] }
  | { ok: false; error: string };

/** Email is stored on the profile row now that Clerk owns identity. */

function readDeletedAt(settings: ProfileSettings | null | undefined): string | null {
  if (settings && typeof settings === "object" && !Array.isArray(settings)) {
    const value = (settings as Record<string, unknown>).deleted_at;
    return typeof value === "string" ? value : null;
  }
  return null;
}

function withDeletedAt(
  settings: ProfileSettings | null | undefined,
  deletedAt: string | null
): ProfileSettings {
  const base: Record<string, unknown> =
    settings && typeof settings === "object" && !Array.isArray(settings)
      ? { ...(settings as Record<string, unknown>) }
      : {};
  if (deletedAt === null) delete base.deleted_at;
  else base.deleted_at = deletedAt;
  return base as unknown as ProfileSettings;
}

function mapUserError(dict: Dict, message: string): string {
  if (/row.?level security|permission denied|42501|violates|denied/i.test(message)) {
    return dict.userManagement.notAuthorized;
  }
  return dict.userManagement.genericError;
}

/** Replace a user's branch assignments (branch_user_access many-to-many). */
async function replaceBranchAccess(
  userId: string,
  branchIds: string[]
): Promise<string | null> {
  const service = createServiceClient();
  const { error: deleteError } = await service
    .from("branch_user_access")
    .delete()
    .eq("user_id", userId);
  if (deleteError) return deleteError.message;
  if (branchIds.length === 0) return null;
  const { error: insertError } = await service
    .from("branch_user_access")
    .insert(branchIds.map((branch_id) => ({ branch_id, user_id: userId })));
  return insertError?.message ?? null;
}

/** Ensure the requested branches actually exist (never trust the client). */
async function branchesExist(branchIds: string[]): Promise<boolean> {
  if (branchIds.length === 0) return false;
  const service = createServiceClient();
  const { data, error } = await service
    .from("branches")
    .select("id")
    .in("id", branchIds);
  if (error || !data) return false;
  return data.length === branchIds.length;
}

/** Fetch a managed target profile; refutable if missing/not manageable. */
async function fetchManagedTarget(
  userId: string
): Promise<Database["public"]["Tables"]["profiles"]["Row"] | null> {
  const service = createServiceClient();
  const { data } = await service
    .from("profiles")
    .select("id, role, is_active, settings, clerk_id")
    .eq("id", userId)
    .maybeSingle();
  if (!data || !isManagedRole(data.role)) return null;
  return data as Database["public"]["Tables"]["profiles"]["Row"];
}

export async function listUsersAction(
  input: unknown = {}
): Promise<UsersActionResult> {
  const dict = await getDict();
  await requireSuperAdmin();

  const parsed = usersListSchema().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.userManagement.genericError };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, role, is_active, last_login_at, created_at, settings"
    )
    .in("role", ["admin", "accountant"])
    .order("created_at", { ascending: false });

  if (error) return { ok: false, error: dict.userManagement.genericError };

  const all = (data ?? []) as Database["public"]["Tables"]["profiles"]["Row"][];
  let rows = all.filter((row) => readDeletedAt(row.settings) === null);

  if (parsed.data.role !== "all") {
    rows = rows.filter((row) => row.role === parsed.data.role);
  }

  if (parsed.data.status !== "all") {
    rows = rows.filter((row) =>
      parsed.data.status === "active" ? row.is_active : !row.is_active
    );
  }

  if (rows.length === 0) return { ok: true, users: [] };

  const ids = rows.map((row) => row.id);
  const { data: accessResult } = await supabase
    .from("branch_user_access")
    .select("user_id, branch_id")
    .in("user_id", ids);

  const branchesByUser = new Map<string, string[]>();
  for (const row of accessResult ?? []) {
    const list = branchesByUser.get(row.user_id) ?? [];
    list.push(row.branch_id);
    branchesByUser.set(row.user_id, list);
  }

  const search = (parsed.data.search ?? "").trim().toLowerCase();

  const users: UserRow[] = rows
    .filter((row) => {
      if (!search) return true;
      return `${row.full_name} ${row.email ?? ""}`
        .toLowerCase()
        .includes(search);
    })
    .map((row) => ({
      id: row.id,
      full_name: row.full_name,
      email: row.email ?? "",
      role: row.role,
      is_active: row.is_active,
      deleted_at: readDeletedAt(row.settings),
      last_login_at: row.last_login_at,
      created_at: row.created_at,
      branch_ids: branchesByUser.get(row.id) ?? [],
    }));

  return { ok: true, users };
}

export async function createUserAction(input: unknown): Promise<ActionResult> {
  const dict = await getDict();
  const session = await requireSuperAdmin();

  const parsed = createUserSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const role = parsed.data.role as ManagedRole;
  if (!(await branchesExist(parsed.data.branchIds))) {
    return { ok: false, error: dict.userManagement.notAuthorized };
  }

  const service = createServiceClient();
  const email = parsed.data.email.toLowerCase();

  // ── 1. Create the Clerk user (identity + password) ──
  const client = await clerkClient();
  let clerkUserId: string;
  try {
    const created = await client.users.createUser({
      emailAddress: [email],
      password: parsed.data.password,
      firstName: parsed.data.fullName,
    });
    clerkUserId = created.id;
  } catch (error) {
    if (isClerkPasswordPolicyError(error)) {
      return { ok: false, error: dict.validation.passwordPolicy };
    }
    if (isClerkEmailTakenError(error)) {
      return { ok: false, error: dict.userManagement.emailTaken };
    }
    console.error("[users] Clerk createUser failed:", error);
    return { ok: false, error: dict.userManagement.genericError };
  }

  // ── 2. Create/repair the application profile (Clerk id ≠ profile id) ──
  const { data: existingProfile } = await service
    .from("profiles")
    .select("id")
    .eq("organization_id", session.profile.organization_id)
    .ilike("email", email)
    .limit(1)
    .maybeSingle();

  const profileValues = {
    organization_id: session.profile.organization_id,
    clerk_id: clerkUserId,
    email,
    role,
    full_name: parsed.data.fullName,
    is_active: true,
    settings: withDeletedAt(null, null),
  };

  const { data: profile, error: profileError } = existingProfile
    ? await service
        .from("profiles")
        .update(profileValues)
        .eq("id", existingProfile.id)
        .select("id")
        .single()
    : await service
        .from("profiles")
        .insert(profileValues)
        .select("id")
        .single();

  if (profileError || !profile) {
    await client.users.deleteUser(clerkUserId).catch(() => undefined);
    return {
      ok: false,
      error: mapUserError(dict, profileError?.message ?? ""),
    };
  }

  const accessError = await replaceBranchAccess(profile.id, parsed.data.branchIds);
  if (accessError) {
    if (existingProfile) {
      await service
        .from("profiles")
        .update({ clerk_id: null })
        .eq("id", profile.id);
    } else {
      await service.from("profiles").delete().eq("id", profile.id);
    }
    await client.users.deleteUser(clerkUserId).catch(() => undefined);
    return { ok: false, error: mapUserError(dict, accessError) };
  }

  revalidatePath("/super-admin/users");
  return { ok: true };
}

export async function updateUserAction(input: unknown): Promise<ActionResult> {
  const dict = await getDict();
  const session = await requireSuperAdmin();

  const parsed = updateUserSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  if (parsed.data.id === session.profile.id) {
    return { ok: false, error: dict.userManagement.editSelf };
  }

  if (!(await branchesExist(parsed.data.branchIds))) {
    return { ok: false, error: dict.userManagement.notAuthorized };
  }

  const target = await fetchManagedTarget(parsed.data.id);
  if (!target) return { ok: false, error: dict.userManagement.genericError };

  const settings = parsed.data.isActive
    ? withDeletedAt(target.settings, null)
    : target.settings;

  const service = createServiceClient();
  const { error: updateError } = await service
    .from("profiles")
    .update({
      role: parsed.data.role,
      full_name: parsed.data.fullName,
      is_active: parsed.data.isActive,
      settings,
    })
    .eq("id", parsed.data.id);
  if (updateError) return { ok: false, error: mapUserError(dict, updateError.message) };

  if (target.clerk_id) {
    const client = await clerkClient();
    const action = parsed.data.isActive
      ? client.users.unbanUser(target.clerk_id)
      : client.users.banUser(target.clerk_id);
    await action.catch((error) =>
      console.error("[users] Clerk ban/unban failed:", error)
    );
  }

  const accessError = await replaceBranchAccess(parsed.data.id, parsed.data.branchIds);
  if (accessError) return { ok: false, error: mapUserError(dict, accessError) };

  revalidatePath("/super-admin/users");
  return { ok: true };
}

export async function setUserActiveAction(input: unknown): Promise<ActionResult> {
  const dict = await getDict();
  const session = await requireSuperAdmin();

  const parsed = setUserActiveSchema().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.userManagement.genericError };
  }

  if (parsed.data.id === session.profile.id) {
    return { ok: false, error: dict.userManagement.editSelf };
  }

  const target = await fetchManagedTarget(parsed.data.id);
  if (!target) return { ok: false, error: dict.userManagement.genericError };

  const settings = parsed.data.active
    ? withDeletedAt(target.settings, null)
    : target.settings;

  const service = createServiceClient();
  const { error } = await service
    .from("profiles")
    .update({ is_active: parsed.data.active, settings })
    .eq("id", parsed.data.id);
  if (error) return { ok: false, error: mapUserError(dict, error.message) };

  if (target.clerk_id) {
    const client = await clerkClient();
    const action = parsed.data.active
      ? client.users.unbanUser(target.clerk_id)
      : client.users.banUser(target.clerk_id);
    await action.catch((banError) =>
      console.error("[users] Clerk ban/unban failed:", banError)
    );
  }

  revalidatePath("/super-admin/users");
  return { ok: true };
}

export async function deleteUserAction(input: unknown): Promise<ActionResult> {
  const dict = await getDict();
  const session = await requireSuperAdmin();

  const parsed = userIdSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.userManagement.genericError };
  }

  if (parsed.data.id === session.profile.id) {
    return { ok: false, error: dict.userManagement.editSelf };
  }

  const target = await fetchManagedTarget(parsed.data.id);
  if (!target) return { ok: false, error: dict.userManagement.genericError };

  // Hard delete: revoke the Clerk identity, then remove the profile row.
  const service = createServiceClient();

  if (target.clerk_id) {
    const client = await clerkClient();
    await client.users.deleteUser(target.clerk_id).catch((error) => {
      console.error("[users] Clerk deleteUser failed:", error);
    });
  }

  const { error: accessError } = await service
    .from("branch_user_access")
    .delete()
    .eq("user_id", parsed.data.id);
  if (accessError) {
    console.error("Branch access cleanup error:", accessError);
  }

  const { error: profileError } = await service
    .from("profiles")
    .delete()
    .eq("id", parsed.data.id);
  if (profileError) {
    console.error("Profile deletion error:", profileError);
    return { ok: false, error: dict.userManagement.genericError };
  }

  revalidatePath("/super-admin/users");
  return { ok: true };
}

/** Shared guard so only super admins reach this module; exported for pages. */
export async function requireUsersAccess(): Promise<AdminUser> {
  return requireSuperAdmin();
}