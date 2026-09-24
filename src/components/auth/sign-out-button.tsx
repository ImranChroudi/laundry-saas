"use client";

import { useState, useTransition } from "react";
import { Loader2, LogOut } from "lucide-react";

import { signOutAction } from "@/actions/auth";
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

export function SignOutButton({ dict }: { dict: Dict }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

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
              onClick={() => startTransition(() => signOutAction())}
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