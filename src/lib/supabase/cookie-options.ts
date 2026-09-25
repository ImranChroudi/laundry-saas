import type { CookieOptions } from "@supabase/ssr";

const MAX_AGE_DAYS = 400;

export const AUTH_COOKIE_OPTIONS: CookieOptions = {
  path: "/",
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  maxAge: MAX_AGE_DAYS * 24 * 60 * 60,
};