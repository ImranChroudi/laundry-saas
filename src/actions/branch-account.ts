"use server";

import { revalidatePath } from "next/cache";

import { getProfileByUserId } from "@/lib/auth/guard";
import { canAccessDashboard } from "@/lib/auth/roles";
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
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: dict.branchDetail.notAuthorized };

  const profile = await getProfileByUserId(user.id);
  if (!profile || !canAccessDashboard(profile.role)) {
    return { ok: false, error: dict.branchDetail.notAuthorized };
  }

  const { data: isSuper, error } = await supabase.rpc("is_super_admin");
  if (error || !isSuper) {
    return { ok: false, error: dict.branchDetail.notAuthorized };
  }
  return { ok: true };
}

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

  const service = createServiceClient();

  // First, try to find existing user with this email
  const { data: existingUsers } = await service.auth.admin.listUsers({
    perPage: 1000,
  });

  let userId: string | null = null;
  if (existingUsers?.users) {
    const existingUser = existingUsers.users.find(u => u.email?.toLowerCase() === branch.email.toLowerCase());
    if (existingUser) {
      userId = existingUser.id;
    }
  }

  let user: { user: { id: string } | null } | null = null;
  let createError: { message: string } | null = null;

  if (userId) {
    // Update existing user
    const { error: updateError } = await service.auth.admin.updateUserById(userId, {
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { full_name: branch.name },
    });
    if (!updateError) {
      user = { user: { id: userId } };
    } else {
      createError = updateError;
    }
  } else {
    // Create new user
    const result = await service.auth.admin.createUser({
      email: branch.email.toLowerCase(),
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { full_name: branch.name },
    });
    user = result.data;
    createError = result.error;
  }

  if (createError || !user?.user) {
    if (/user_already_exists|already registered/i.test(createError?.message ?? "")) {
      return { ok: false, error: dict.branchDetail.emailTaken };
    }
    return { ok: false, error: dict.branchDetail.genericError };
  }

  // Always create/repair the profile row. For a brand-new user the
  // handle_new_user trigger creates it, but when we reuse an existing auth
  // user (e.g. after a DB wipe) no profile exists and the app would reject
  // the login at the profile gate.
  const { error: profileError } = await service
    .from("profiles")
    .upsert(
      {
        id: user.user.id,
        full_name: branch.name,
        role: "branch_employee",
        is_active: true,
      },
      { onConflict: "id" }
    );

  if (profileError) {
    return { ok: false, error: dict.branchDetail.genericError };
  }

  // Ensure branch_user_access is updated
  const { error: deleteAccessError } = await service
    .from("branch_user_access")
    .delete()
    .eq("branch_id", branch.id);

  const { error: accessError } = await service
    .from("branch_user_access")
    .insert({ branch_id: branch.id, user_id: user.user.id });

  if (accessError) {
    await service.auth.admin.deleteUser(user.user.id).catch(() => undefined);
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
  const { error } = await service.auth.admin.updateUserById(userRow.user_id, {
    password: parsed.data.password,
  });
  if (error) return { ok: false, error: dict.branchDetail.genericError };

  revalidatePath(`/admin/branches/${parsed.data.branch_id}`);
  return { ok: true };
}