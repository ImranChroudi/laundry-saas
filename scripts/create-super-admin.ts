/**
 * One-off bootstrap / rescue: create (or promote) a super_admin.
 *
 * Identity lives in Clerk (e-mail + password), so this script uses the Clerk
 * Backend API. The application profile (`public.profiles`) is then linked to
 * the Clerk user and promoted to super_admin.
 *
 * Loads credentials from .env.local (or the process environment).
 *   npx tsx scripts/create-super-admin.ts
 *
 * Required env vars:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   CLERK_SECRET_KEY
 *   SUPER_ADMIN_EMAIL
 *   SUPER_ADMIN_PASSWORD   (>= 8 chars)
 */
import { createClerkClient } from "@clerk/backend";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Database } from "../src/types/database";
import { clerkErrorCodes, clerkErrorMessage } from "../src/lib/clerk/errors";

/**
 * Clerk enforces a password policy on the instance (length, breach checks).
 * 15 is the minimum used by this project's instance; the API still validates,
 * so a stricter policy is reported as a readable error below.
 */
const MIN_PASSWORD_LENGTH = 15;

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

async function resolveOrganizationId(
  supabase: SupabaseClient<Database>
): Promise<string> {
  const { data: existing, error } = await supabase
    .from("organizations")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (existing) return existing.id;

  const { data: created, error: createError } = await supabase
    .from("organizations")
    .insert({
      name: "Default Organization",
      slug: "default",
      subscription_status: "active",
    })
    .select("id")
    .single();

  if (createError || !created) {
    throw createError ?? new Error("Could not create the default organization.");
  }
  return created.id;
}

async function main(): Promise<void> {
  loadLocalEnv();

  const email = process.env.SUPER_ADMIN_EMAIL;
  const password = process.env.SUPER_ADMIN_PASSWORD;
  const clerkSecretKey = process.env.CLERK_SECRET_KEY;

  if (!email || !password) {
    console.error(
      "Missing SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD in the environment."
    );
    process.exit(1);
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    console.error(
      `SUPER_ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters (Clerk password policy).`
    );
    process.exit(1);
  }
  if (!clerkSecretKey) {
    console.error("Missing CLERK_SECRET_KEY in the environment.");
    process.exit(1);
  }

  const supabase = createScriptClient();
  const clerk = createClerkClient({ secretKey: clerkSecretKey });

  const normalizedEmail = email.toLowerCase();

  // 1) Resolve or create the Clerk user.
  const list = await clerk.users.getUserList({
    emailAddress: [normalizedEmail],
  });

  let clerkUserId: string;
  const existing = list.data[0];

  try {
    if (existing) {
      clerkUserId = existing.id;
      await clerk.users.updateUser(clerkUserId, { password });
      console.log(`[info] Clerk user ${normalizedEmail} already existed.`);
    } else {
      const created = await clerk.users.createUser({
        emailAddress: [normalizedEmail],
        password,
        firstName: "Super Admin",
      });
      clerkUserId = created.id;
      console.log(`[info] created Clerk user ${normalizedEmail}.`);
    }
  } catch (error) {
    console.error("[failed] Clerk rejected the user:", clerkErrorMessage(error));
    for (const code of clerkErrorCodes(error)) {
      console.error(`  error code: ${code}`);
    }
    process.exit(1);
  }

  // 2) Link the profile row and promote it to super_admin.
  const organizationId = await resolveOrganizationId(supabase);

  const { data: linkedProfile } = await supabase
    .from("profiles")
    .select("id")
    .eq("clerk_id", clerkUserId)
    .maybeSingle();

  const { data: emailProfile } = linkedProfile
    ? { data: null }
    : await supabase
        .from("profiles")
        .select("id")
        .eq("organization_id", organizationId)
        .ilike("email", normalizedEmail)
        .limit(1)
        .maybeSingle();

  const existingProfileId = linkedProfile?.id ?? emailProfile?.id ?? null;

  const profileValues = {
    organization_id: organizationId,
    clerk_id: clerkUserId,
    email: normalizedEmail,
    full_name: "Super Admin",
    role: "super_admin" as const,
    is_active: true,
  };

  const { error: profileError } = existingProfileId
    ? await supabase
        .from("profiles")
        .update(profileValues)
        .eq("id", existingProfileId)
    : await supabase.from("profiles").insert(profileValues);

  if (profileError) throw profileError;

  console.log(`[ok] super_admin role assigned to ${normalizedEmail}`);
  console.log(
    "[hint] remove SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD from your environment now."
  );
}

main().catch((e) => {
  console.error("[failed]", e);
  process.exit(1);
});
