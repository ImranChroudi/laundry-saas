"use client";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

type ClerkBrowser = {
  session?: {
    getToken: (options?: { template?: string }) => Promise<string | null>;
  } | null;
};

/**
 * Browser Supabase client.
 *
 * Supabase no longer owns a session: the access token is the Clerk session
 * token (verified by Supabase's native Clerk third-party-auth integration).
 * Clerk loads its browser SDK before any client interaction, so
 * `window.Clerk` is available by the time a query runs.
 *
 * Uses `@supabase/supabase-js` instead of `@supabase/ssr` because the SSR
 * helper registers an `onAuthStateChange` listener, which is incompatible
 * with the `accessToken` option.
 *
 * If you are still on the deprecated JWT-template setup, pass
 * `{ template: "supabase" }` to `getToken` here as well.
 */
export function createClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      accessToken: async () => {
        const clerk = (window as unknown as { Clerk?: ClerkBrowser }).Clerk;
        try {
          return (await clerk?.session?.getToken()) ?? null;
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
}
