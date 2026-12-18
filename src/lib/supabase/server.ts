import "server-only";

import { auth } from "@clerk/nextjs/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";

import type { Database } from "@/types/database";

/**
 * Server-side Supabase client.
 *
 * Identity is owned by Clerk. Every PostgREST request carries the Clerk
 * session token, which Supabase verifies through the native Clerk
 * third-party-auth integration (Authentication → Third-party auth → Clerk).
 * Its `sub` claim is the Clerk user id; the SQL bridge in
 * `supabase/migrations/0031_clerk_auth.sql` maps that claim back to
 * `public.profiles.id` so the existing RLS policies keep working unchanged.
 *
 * This intentionally uses `@supabase/supabase-js` rather than
 * `@supabase/ssr`: the SSR helper installs an `onAuthStateChange` listener,
 * which supabase-js forbids when `accessToken` is configured. Clerk already
 * owns session refresh, so there is no Supabase session to sync to cookies.
 *
 * Wrapped in React's `cache()` so every call in the same request (layout,
 * page, guards, server actions) reuses one client and one `auth()` read.
 * Import this helper instead of creating a client per file: `await
 * getSupabase()`.
 *
 * If you are still on the deprecated JWT-template setup, replace `getToken()`
 * with `getToken({ template: "supabase" })` here and in the browser client.
 */
export const getSupabase = cache(async () => {
  const { getToken } = await auth();

  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      accessToken: async () => {
        try {
          return (await getToken()) ?? null;
        } catch (error) {
          console.error("[supabase] failed to mint Clerk token:", error);
          return null;
        }
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }
  );
});
