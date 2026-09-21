"use server";

import { redirect } from "next/navigation";

import { generateCode, hashLoginCode } from "@/lib/auth/codes";
import { AUTH_CODE, canLogin, isBranchEmployee } from "@/lib/auth/roles";
import { getDict } from "@/lib/i18n/get-dictionary";
import { sendLoginCode } from "@/lib/mail/transporter";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  createLoginSchema,
  createCodeSchema,
  createForgotSchema,
  createResetSchema,
} from "@/lib/validators/auth";

// ── Helpers ───────────────────────────────────────────────────────────────────

const CODE_TTL_ISO = () => new Date(Date.now() + AUTH_CODE.TTL_MS).toISOString();
const APP_URL = () => process.env.APP_URL ?? "http://localhost:3000";

// ── Language ──────────────────────────────────────────────────────────────────

// Language switching is handled client-side (LanguageSwitcher sets the cookie).

// ── Login (step 1) ───────────────────────────────────────────────────────────

export type LoginResult = { error: string } | undefined;

export async function loginAction(input: unknown): Promise<LoginResult> {
  const dict = await getDict();
  const parsed = createLoginSchema(dict).safeParse(input);
  if (!parsed.success) return { error: dict.login.invalidCredentials };

  const { email, password } = parsed.data;
  const supabase = await createClient();

  // ── 1. verify credentials via Supabase Auth ──
  const {
    data: { user },
    error: signInError,
  } = await supabase.auth.signInWithPassword({ email, password });

  if (signInError || !user) {
    return { error: dict.login.invalidCredentials };
  }

  // ── 2. role gate (super_admin, admin or branch_employee) ──
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !canLogin(profile.role)) {
    await supabase.auth.signOut();
    return { error: dict.login.invalidCredentials };
  }

  // ── 3. create login code (service role — bypasses user RLS) ──
  const service = createServiceClient();

  // clear any prior outstanding codes for this user
  await service
    .from("login_codes")
    .delete()
    .eq("user_id", user.id)
    .is("verified_at", null);

  const code = generateCode();
  const { salt, hash } = hashLoginCode(code);

  const { error: insertError } = await service.from("login_codes").insert({
    user_id: user.id,
    email: user.email!,
    code_salt: salt,
    code_hash: hash,
    expires_at: CODE_TTL_ISO(),
  });

  if (insertError) {
    await supabase.auth.signOut();
    return { error: dict.login.invalidCredentials };
  }

  // ── 4. send email via Nodemailer (best-effort; don't block on transient SMTP errors) ──
  await sendLoginCode(user.email!, code).catch((e) =>
    console.error("[loginAction] SMTP send failed:", e)
  );

  redirect("/verify");
}

// ── Verify (step 2) ──────────────────────────────────────────────────────────

type VerifyResult = { error: string; attemptsLeft?: number };

const VERIFY_ERROR_BY_REASON = {
  not_found: "notFound",
  expired: "expired",
  locked: "locked",
  invalid: "invalidCode",
} as const;

export async function verifyAction(input: unknown): Promise<VerifyResult> {
  const dict = await getDict();
  const parsed = createCodeSchema(dict).safeParse(input);
  if (!parsed.success) return { error: dict.verify.invalidCode };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: dict.verify.notAuthenticated };

  // RPC call: enforces auth.uid(), expiry, attempts, hash
  const { data: result, error: rpcError } = await supabase.rpc(
    "verify_login_code",
    { p_user_id: user.id, p_code: parsed.data.code }
  );

  if (rpcError) return { error: dict.verify.serverError };

  const r = result as {
    ok: boolean;
    reason?: string;
    attempts_left?: number;
  };

  if (!r.ok) {
    const messageKey =
      VERIFY_ERROR_BY_REASON[(r.reason ?? "") as keyof typeof VERIFY_ERROR_BY_REASON] ??
      "invalidCode";
    return {
      error: dict.verify[messageKey],
      attemptsLeft: r.attempts_left,
    };
  }

  // Stamp branch activity (audit only — never used for access decisions).
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile && isBranchEmployee(profile.role)) {
    const service = createServiceClient();
    const { data: access } = await service
      .from("branch_user_access")
      .select("branch_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (access) {
      await service
        .from("branches")
        .update({ last_login: new Date().toISOString() })
        .eq("id", access.branch_id);
    }
    redirect("/branch");
  }

  redirect("/admin");
}

// ── Resend code ───────────────────────────────────────────────────────────────

type ResendResult = { error: string } | { success: string };

export async function resendAction(): Promise<ResendResult> {
  const dict = await getDict();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: dict.verify.notAuthenticated };

  // ── check cooldown (latest unverified row must be >=60s old) ──
  const { data: latest } = await supabase
    .from("login_codes")
    .select("created_at")
    .eq("user_id", user.id)
    .is("verified_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latest) {
    const age = Date.now() - new Date(latest.created_at).getTime();
    if (age < AUTH_CODE.RESEND_COOLDOWN_MS) {
      return { error: dict.verify.cooldown };
    }
  }

  // ── invalidate old rows and issue a fresh code ──
  const service = createServiceClient();

  await service
    .from("login_codes")
    .delete()
    .eq("user_id", user.id)
    .is("verified_at", null);

  const code = generateCode();
  const { salt, hash } = hashLoginCode(code);

  const { error: insertError } = await service.from("login_codes").insert({
    user_id: user.id,
    email: user.email!,
    code_salt: salt,
    code_hash: hash,
    expires_at: CODE_TTL_ISO(),
  });

  if (insertError) return { error: dict.verify.serverError };

  await sendLoginCode(user.email!, code).catch((e) =>
    console.error("[resendAction] SMTP send failed:", e)
  );

  return { success: dict.verify.resent };
}

// ── Forgot password ───────────────────────────────────────────────────────────

type ForgotResult = { ok: true };

export async function forgotPasswordAction(input: unknown): Promise<ForgotResult> {
  const dict = await getDict();
  const parsed = createForgotSchema(dict).safeParse(input);

  // Always return success (regardless of parse or Supabase errors) to prevent
  // account enumeration through different error states.
  if (!parsed.success) return { ok: true };

  const supabase = await createClient();
  const origin = APP_URL();

  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/reset-password`,
  });

  return { ok: true };
}

// ── Update password (after Supabase recovery link exchange) ───────────────────

type ResetResult = { ok: true } | { error: string };

export async function updatePasswordAction(input: unknown): Promise<ResetResult> {
  const dict = await getDict();

  const code =
    typeof (input as Record<string, unknown> | null)?.code === "string"
      ? (input as Record<string, string>).code.trim()
      : "";
  if (!code) return { error: dict.reset.invalidOrExpired };

  const parsed = createResetSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  // Exchange the recovery code for a session here, in a Server Action, where
  // Next.js allows writing the auth cookies. Doing this during a Server
  // Component render (previous approach) never persisted the session, so a
  // follow-up request had no session cookie and getUser() returned null.
  const supabase = await createClient();
  const { data: exchange, error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError || !exchange.session) {
    return { error: dict.reset.invalidOrExpired };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (updateError) return { error: dict.reset.invalidOrExpired };

  await supabase.auth.signOut();
  return { ok: true };
}

// ── Sign out ──────────────────────────────────────────────────────────────────

export async function signOutAction() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profile && isBranchEmployee(profile.role)) {
      const { data: access } = await supabase
        .from("branch_user_access")
        .select("branch_id")
        .eq("user_id", user.id)
        .maybeSingle();
      if (access) {
        const service = createServiceClient();
        await service
          .from("branches")
          .update({ last_logout: new Date().toISOString() })
          .eq("id", access.branch_id);
      }
    }
  }

  await supabase.auth.signOut();
  redirect("/login");
}