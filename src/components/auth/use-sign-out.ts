"use client";

import { useClerk } from "@clerk/nextjs";
import { useCallback } from "react";
import { toast } from "sonner";

/**
 * Client-side sign-out helper. Clerk sessions are cookie/JS-managed, so
 * signing out must happen in the browser (a server action cannot clear them).
 *
 * After Clerk clears its session we do a hard navigation to the landing page;
 * using the Next client router can leave the protected page rendered from the
 * router cache until a refresh, which looks like the sign-out did nothing.
 */
export function useSignOut(errorMessage: string) {
  const { signOut } = useClerk();

  return useCallback(async () => {
    try {
      await signOut({ redirectUrl: "/" });
    } catch (error) {
      console.error("[auth] sign out failed:", error);
      toast.error(errorMessage);
      return;
    }

    // Hard navigation: the server must receive the request without the Clerk
    // cookies so every layout guard re-runs.
    window.location.replace("/");
  }, [errorMessage, signOut]);
}
