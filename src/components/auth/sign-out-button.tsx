"use client";

import { useClerk } from "@clerk/nextjs";
import { Loader2, LogOut } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Dict } from "@/lib/i18n/dictionaries";

/**
 * Sign-out has to run in the browser (Clerk owns the session cookies).
 *
 * We deliberately do not rely on Clerk's `redirectUrl`: it goes through the
 * Next client router, which can keep rendering the cached dashboard after the
 * session is cleared. A hard navigation guarantees the server sees the request
 * without cookies and every layout guard re-runs.
 */
export function SignOutButton({ dict }: { dict: Dict }) {
  const { signOut } = useClerk();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    setPending(true);
    try {
      await signOut({ redirectUrl: "/" });
    } catch (error) {
      console.error("[auth] sign out failed:", error);
      toast.error(dict.common.signOutError);
      setPending(false);
      return;
    }
    window.location.replace("/");
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        {pending ? <Loader2 className="animate-spin" /> : <LogOut />}
        {dict.common.signOut}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dict.branchHome.logoutTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {dict.branchHome.logoutDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {dict.branchHome.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                void handleSignOut();
              }}
            >
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                dict.branchHome.confirm
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
