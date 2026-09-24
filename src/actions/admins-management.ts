"use server";

import { revalidatePath } from "next/cache";

import { requireAdminPermissions, type AdminUser } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import type { Dict } from "@/lib/i18n/dictionaries";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { Database } from "@/types/database";
import {
  adminUserIdSchema,
  adminsListSchema,
  createAdminSchema,
  setAdminActiveSchema,
  setAdminBranchesSchema,
  setAdminPermissionsSchema,
  updateAdminSchema,
} from "@/lib/validators/admins-management";

type AdminRole = Database["public"]["Enums"]["user_role"];
type ProfileSettings = Database["public"]["Tables"]["profiles"]["Row"]["settings"];

export type AdminRow = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string;
  role: AdminRole;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  deleted_at: string | null;
  permissions: string[];
  branch_ids: string[];
};

type ActionResult = { ok: true } | { ok: false; error: string };
type AdminActionResult = { ok: true; admins: AdminRow[] } | { ok: false; error: string };

function permissionList(permissions: unknown): string[] {
  if (Array.isArray(permissions)) {
    return permissions.filter((p): p is string => typeof p === "string");
  }
  if (permissions && typeof permissions === "object") {
    return Object.entries(permissions as Record<string, unknown>)
      .filter(([, value]) => value === true)
      .map(([key]) => key);
  }
  return [];
}

function permissionMap(keys: string[]): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const key of keys) out[key] = true;
  return out;
}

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

function mapAdminError(dict: Dict, message: string): string {
  if (/row.?level security|permission denied|42501|violates|denied/i.test(message)) {
    return dict.adminManagement.notAuthorized;
  }
  return dict.adminManagement.genericError;
}

function validateAdminRoleScope(
  session: AdminUser,
  role: AdminRole,
  branchIds: string[],
  dict: Dict
): string | null {
  if (role === ROLE.SUPER_ADMIN && session.profile.role !== ROLE.SUPER_ADMIN) {
    return dict.adminManagement.notAuthorized;
  }
  if (role === ROLE.ADMIN) {
    if (branchIds.length === 0) return dict.adminManagement.noScope;
    const scope = session.access.branchScope;
    if (!scope.isGlobal) {
      const allowed = new Set(scope.branchIds);
      if (branchIds.some((id) => !allowed.has(id))) {
        return dict.adminManagement.notAuthorized;
      }
    }
  }
  return null;
}

async function fetchAuthEmails(): Promise<Map<string, string>> {
  const service = createServiceClient();
  const emails = new Map<string, string>();
  try {
    for (let page = 1; page <= 10; page++) {
      const { data, error } = await service.auth.admin.listUsers({
        page,
        perPage: 1000,
      });
      if (error || !data?.users || data.users.length === 0) break;
      for (const user of data.users) {
        if (user.id && user.email) emails.set(user.id, user.email);
      }
      if (data.users.length < 1000) break;
    }
  } catch {
    return emails;
  }
  return emails;
}

async function upsertPermissions(
  userId: string,
  permissions: string[]
): Promise<string | null> {
  const service = createServiceClient();
  const { error } = await service
    .from("admin_permissions")
    .upsert(
      { user_id: userId, permissions: permissionMap(permissions) },
      { onConflict: "user_id" }
    );
  return error?.message ?? null;
}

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

async function findPromotableProfile(fullName: string, phone: string | null) {
  const service = createServiceClient();
  if (phone) {
    const { data } = await service
      .from("profiles")
      .select("id, settings")
      .eq("role", ROLE.BRANCH_EMPLOYEE)
      .eq("phone", phone)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) return data;
  }
  const { data } = await service
    .from("profiles")
    .select("id, settings")
    .eq("role", ROLE.BRANCH_EMPLOYEE)
    .ilike("full_name", fullName)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

async function replaceAdminState(
  userId: string,
  profileUpdate: Database["public"]["Tables"]["profiles"]["Update"],
  permissions: string[],
  branchIds: string[]
): Promise<string | null> {
  const service = createServiceClient();
  const { error: updateError } = await service
    .from("profiles")
    .update(profileUpdate)
    .eq("id", userId);
  if (updateError) return updateError.message;
  const permissionError = await upsertPermissions(userId, permissions);
  if (permissionError) return permissionError;
  return replaceBranchAccess(userId, branchIds);
}

export async function listAdminsAction(input: unknown): Promise<AdminActionResult> {
  const dict = await getDict();
  await requireAdminPermissions(["admin_users.manage"]);

  const parsed = adminsListSchema().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.adminManagement.genericError };
  }

  const emails = await fetchAuthEmails();
  const supabase = await createClient();
  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("id, full_name, phone, role, is_active, last_login_at, created_at, settings")
    .order("created_at", { ascending: false });

  if (error) return { ok: false, error: dict.adminManagement.genericError };

  const all = (profiles ?? []) as Database["public"]["Tables"]["profiles"]["Row"][];
  let rows = all;
  const roleFilter = parsed.data.role;
  if (roleFilter !== "all") rows = rows.filter((row) => row.role === roleFilter);

  const statusFilter = parsed.data.status;
  if (statusFilter !== "all") {
    if (statusFilter === "active") {
      rows = rows.filter((row) => row.is_active && readDeletedAt(row.settings) === null);
    } else if (statusFilter === "inactive") {
      rows = rows.filter((row) => !row.is_active && readDeletedAt(row.settings) === null);
    } else {
      rows = rows.filter((row) => readDeletedAt(row.settings) !== null);
    }
  }

  if (rows.length === 0) return { ok: true, admins: [] };

  const ids = rows.map((row) => row.id);
  const [permissionsResult, accessResult] = await Promise.all([
    supabase.from("admin_permissions").select("user_id, permissions").in("user_id", ids),
    supabase.from("branch_user_access").select("user_id, branch_id").in("user_id", ids),
  ]);

  const permissionsByUser = new Map(
    (permissionsResult.data ?? []).map((row) => [row.user_id, row.permissions])
  );
  const branchesByUser = new Map<string, string[]>();
  for (const row of accessResult.data ?? []) {
    const list = branchesByUser.get(row.user_id) ?? [];
    list.push(row.branch_id);
    branchesByUser.set(row.user_id, list);
  }

  const search = (parsed.data.search ?? "").trim().toLowerCase();

  const admins: AdminRow[] = rows
    .filter((row) => {
      if (!search) return true;
      const haystack = `${row.full_name} ${row.phone ?? ""} ${emails.get(row.id) ?? ""}`
        .toLowerCase();
      return haystack.includes(search);
    })
    .map((row) => ({
      id: row.id,
      full_name: row.full_name,
      phone: row.phone,
      email: emails.get(row.id) ?? "",
      role: row.role,
      is_active: row.is_active,
      last_login_at: row.last_login_at,
      created_at: row.created_at,
      deleted_at: readDeletedAt(row.settings),
      permissions: permissionList(permissionsByUser.get(row.id)),
      branch_ids: branchesByUser.get(row.id) ?? [],
    }));

  return { ok: true, admins };
}

export async function createAdminAction(input: unknown): Promise<ActionResult> {
  const dict = await getDict();
  const session = await requireAdminPermissions(["admin_users.manage"]);

  const parsed = createAdminSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const guardError = validateAdminRoleScope(
    session,
    parsed.data.role,
    parsed.data.branch_ids,
    dict
  );
  if (guardError) return { ok: false, error: guardError };

  const phone = parsed.data.phone?.trim() ? parsed.data.phone.trim() : null;
  const target = await findPromotableProfile(parsed.data.full_name.trim(), phone);
  if (!target) return { ok: false, error: dict.adminManagement.genericError };

  const error = await replaceAdminState(
    target.id,
    {
      role: parsed.data.role,
      full_name: parsed.data.full_name.trim(),
      phone,
      is_active: true,
      settings: withDeletedAt(target.settings, null),
    },
    parsed.data.permissions,
    parsed.data.role === ROLE.SUPER_ADMIN ? [] : parsed.data.branch_ids
  );
  if (error) return { ok: false, error: mapAdminError(dict, error) };

  revalidatePath("/admin/admins");
  return { ok: true };
}

export async function updateAdminAction(input: unknown): Promise<ActionResult> {
  const dict = await getDict();
  const session = await requireAdminPermissions(["admin_users.manage"]);

  const parsed = updateAdminSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  if (parsed.data.id === session.profile.id) {
    return { ok: false, error: dict.adminManagement.editSelf };
  }

  const guardError = validateAdminRoleScope(
    session,
    parsed.data.role,
    parsed.data.branch_ids,
    dict
  );
  if (guardError) return { ok: false, error: guardError };

  const service = createServiceClient();
  const { data: target, error: fetchError } = await service
    .from("profiles")
    .select("id, role, is_active, settings")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (fetchError || !target) return { ok: false, error: dict.adminManagement.genericError };

  if (target.role === ROLE.SUPER_ADMIN) {
    if (session.profile.role !== ROLE.SUPER_ADMIN) {
      return { ok: false, error: dict.adminManagement.notAuthorized };
    }
    if (!parsed.data.is_active) {
      return { ok: false, error: dict.adminManagement.notAuthorized };
    }
  }

  const phone = parsed.data.phone?.trim() ? parsed.data.phone.trim() : null;
  const settings = parsed.data.is_active
    ? withDeletedAt(target.settings, null)
    : target.settings;

  const error = await replaceAdminState(
    parsed.data.id,
    {
      role: parsed.data.role,
      full_name: parsed.data.full_name.trim(),
      phone,
      is_active: parsed.data.is_active,
      settings,
    },
    parsed.data.permissions,
    parsed.data.role === ROLE.SUPER_ADMIN ? [] : parsed.data.branch_ids
  );
  if (error) return { ok: false, error: mapAdminError(dict, error) };

  revalidatePath("/admin/admins");
  return { ok: true };
}

export async function setAdminActiveAction(input: unknown): Promise<ActionResult> {
  const dict = await getDict();
  const session = await requireAdminPermissions(["admin_users.manage"]);

  const parsed = setAdminActiveSchema().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.adminManagement.genericError };
  }

  if (parsed.data.id === session.profile.id) {
    return { ok: false, error: dict.adminManagement.editSelf };
  }

  const service = createServiceClient();
  const { data: target, error: fetchError } = await service
    .from("profiles")
    .select("role, settings")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (fetchError || !target) return { ok: false, error: dict.adminManagement.genericError };

  if (target.role === ROLE.SUPER_ADMIN && !parsed.data.is_active) {
    return { ok: false, error: dict.adminManagement.notAuthorized };
  }

  const settings = parsed.data.is_active
    ? withDeletedAt(target.settings, null)
    : target.settings;

  const { error } = await service
    .from("profiles")
    .update({ is_active: parsed.data.is_active, settings })
    .eq("id", parsed.data.id);
  if (error) return { ok: false, error: mapAdminError(dict, error.message) };

  revalidatePath("/admin/admins");
  return { ok: true };
}

export async function deleteAdminAction(input: unknown): Promise<ActionResult> {
  const dict = await getDict();
  const session = await requireAdminPermissions(["admin_users.manage"]);

  const parsed = adminUserIdSchema(undefined).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.adminManagement.genericError };
  }

  if (parsed.data.id === session.profile.id) {
    return { ok: false, error: dict.adminManagement.editSelf };
  }

  const service = createServiceClient();
  const { data: target, error: fetchError } = await service
    .from("profiles")
    .select("role, is_active, settings")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (fetchError || !target) return { ok: false, error: dict.adminManagement.genericError };

  if (target.role === ROLE.SUPER_ADMIN) {
    return { ok: false, error: dict.adminManagement.notAuthorized };
  }

  const { error } = await service
    .from("profiles")
    .update({
      is_active: false,
      settings: withDeletedAt(target.settings, new Date().toISOString()),
    })
    .eq("id", parsed.data.id);
  if (error) return { ok: false, error: mapAdminError(dict, error.message) };

  revalidatePath("/admin/admins");
  return { ok: true };
}

export async function restoreAdminAction(input: unknown): Promise<ActionResult> {
  const dict = await getDict();
  await requireAdminPermissions(["admin_users.manage"]);

  const parsed = adminUserIdSchema(undefined).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.adminManagement.genericError };
  }

  const service = createServiceClient();
  const { data: target, error: fetchError } = await service
    .from("profiles")
    .select("role, settings")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (fetchError || !target) return { ok: false, error: dict.adminManagement.genericError };

  if (target.role === ROLE.SUPER_ADMIN) {
    return { ok: false, error: dict.adminManagement.notAuthorized };
  }

  const { error } = await service
    .from("profiles")
    .update({
      is_active: true,
      settings: withDeletedAt(target.settings, null),
    })
    .eq("id", parsed.data.id);
  if (error) return { ok: false, error: mapAdminError(dict, error.message) };

  revalidatePath("/admin/admins");
  return { ok: true };
}

export async function setAdminPermissionsAction(input: unknown): Promise<ActionResult> {
  const dict = await getDict();
  const session = await requireAdminPermissions(["admin_users.manage"]);

  const parsed = setAdminPermissionsSchema().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.adminManagement.genericError };
  }

  if (parsed.data.id === session.profile.id) {
    return { ok: false, error: dict.adminManagement.editSelf };
  }

  const service = createServiceClient();
  const { data: target, error: fetchError } = await service
    .from("profiles")
    .select("role")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (fetchError || !target) return { ok: false, error: dict.adminManagement.genericError };

  if (target.role === ROLE.SUPER_ADMIN) {
    return { ok: false, error: dict.adminManagement.notAuthorized };
  }

  const error = await upsertPermissions(parsed.data.id, parsed.data.permissions);
  if (error) return { ok: false, error: mapAdminError(dict, error) };

  revalidatePath("/admin/admins");
  return { ok: true };
}

export async function setAdminBranchesAction(input: unknown): Promise<ActionResult> {
  const dict = await getDict();
  const session = await requireAdminPermissions(["admin_users.manage"]);

  const parsed = setAdminBranchesSchema().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.adminManagement.genericError };
  }

  if (parsed.data.id === session.profile.id) {
    return { ok: false, error: dict.adminManagement.editSelf };
  }

  const service = createServiceClient();
  const { data: target, error: fetchError } = await service
    .from("profiles")
    .select("role")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (fetchError || !target) return { ok: false, error: dict.adminManagement.genericError };

  if (target.role === ROLE.SUPER_ADMIN) {
    return { ok: false, error: dict.adminManagement.notAuthorized };
  }

  const error = await replaceBranchAccess(parsed.data.id, parsed.data.branch_ids);
  if (error) return { ok: false, error: mapAdminError(dict, error) };

  revalidatePath("/admin/admins");
  return { ok: true };
}