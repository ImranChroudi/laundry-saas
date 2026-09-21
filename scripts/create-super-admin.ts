/**
 * One-off bootstrap: create the first super_admin.
 *
 * Uses the Supabase Admin API (GoTrue) so the password is hashed and managed
 * correctly by Supabase Auth — we NEVER touch auth.users directly and never
 * store a password ourselves.
 *
 * Run once, then remove the SUPER_ADMIN_* env vars:
 *   npx tsx scripts/create-super-admin.ts
 */
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";

/**
 * Self-contained service client: `src/lib/supabase/service.ts` can't be used
 * here because it imports `server-only` (a Next.js-specific module that is not
 * resolvable when running under plain `tsx`).
 */
function createScriptClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in the environment."
    );
  }
  return createSupabaseClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function findUserByEmail(
  supabase: SupabaseClient<Database>,
  email: string
): Promise<string | null> {
  const { data, error } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (error) throw error;
  const match = data.users.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase()
  );
  return match?.id ?? null;
}

async function main() {
  const email = process.env.SUPER_ADMIN_EMAIL;
  const password = process.env.SUPER_ADMIN_PASSWORD;

  if (!email || !password) {
    console.error(
      "Missing SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD in the environment."
    );
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("SUPER_ADMIN_PASSWORD must be at least 8 characters.");
    process.exit(1);
  }

  const supabase = createScriptClient();

  // 1) Create the auth user (or resolve it if it already exists).
  const { data: created, error: createError } =
    await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // no confirmation email — account is ready to log in
      user_metadata: { full_name: "Super Admin" },
    });

  let userId = created?.user?.id ?? null;
  if (createError) {
    if (!/already been registered|already exists/i.test(createError.message)) {
      throw createError;
    }
    userId = await findUserByEmail(supabase, email);
    if (!userId) throw new Error(`Could not resolve existing user ${email}`);
    console.log(`[info] user ${email} already existed — upgrading role.`);
  }

  if (!userId) throw new Error(`Could not resolve user id for ${email}`);

  // 2) Set the profile role. The handle_new_user DB trigger created the
  //    profile row (default role = branch_employee) for freshly created users.
  const { error: roleError } = await supabase
    .from("profiles")
    .update({ role: "super_admin" })
    .eq("id", userId);

  if (roleError) throw roleError;

  console.log(`[ok] super_admin role assigned to ${email}`);
  console.log(
    "[hint] remove SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD from your environment now."
  );
}

main().catch((e) => {
  console.error("[failed]", e);
  process.exit(1);
});