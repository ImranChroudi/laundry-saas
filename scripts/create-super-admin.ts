/**
 * One-off bootstrap / rescue: create (or promote) a super_admin.
 *
 * Uses the Supabase Admin API (GoTrue) so the password is hashed and managed
 * correctly by Supabase Auth — we NEVER touch auth.users directly and never
 * store a password ourselves.
 *
 * Also upserts the profile row, so it works both for brand-new users and after
 * a DB wipe (when profiles rows are gone but auth.users remain).
 *
 * Loads credentials from .env.local (or the process environment).
 *   npx tsx scripts/create-super-admin.ts
 *
 * Required env vars:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   SUPER_ADMIN_EMAIL
 *   SUPER_ADMIN_PASSWORD   (>= 8 chars)
 */
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Database } from "../src/types/database";

/**
 * Load `.env.local` into process.env (Node 20.12+ native loader, with a
 * manual-parser fallback for older runtimes). Doesn't override existing env.
 */
function loadLocalEnv(file = ".env.local"): void {
  try {
    if (typeof process.loadEnvFile === "function") {
      process.loadEnvFile(resolve(file));
      return;
    }
  } catch {
    // fall through to the manual parser
  }

  try {
    const content = readFileSync(resolve(file), "utf8");
    for (const line of content.split("\n")) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)?\s*$/);
      if (!m) continue;
      const value = (m[2] ?? "").trim().replace(/^(['"])(.*)\1$/, "$2");
      if (process.env[m[1]] === undefined) process.env[m[1]] = value;
    }
  } catch {
    // No .env.local — environment variables must be exported instead.
  }
}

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

async function main(): Promise<void> {
  loadLocalEnv();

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
    console.log(`[info] user ${email} already existed — promoting role.`);
  }

  if (!userId) throw new Error(`Could not resolve user id for ${email}`);

  // 2) Create/update the profile row as an active super_admin.
  //    The handle_new_user DB trigger creates the profile for fresh users;
  //    the upsert also resurrects the row after a DB wipe and enforces
  //    role + is_active even if a previous row was incomplete.
  const { error: profileError } = await supabase
    .from("profiles")
    .upsert(
      {
        id: userId,
        full_name: "Super Admin",
        role: "super_admin",
        is_active: true,
      },
      { onConflict: "id" }
    );

  if (profileError) throw profileError;

  console.log(`[ok] super_admin role assigned to ${email}`);
  console.log(
    "[hint] remove SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD from your environment now."
  );
}

main().catch((e) => {
  console.error("[failed]", e);
  process.exit(1);
});