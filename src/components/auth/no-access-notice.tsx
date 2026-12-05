import { ShieldAlert } from "lucide-react";

import { SignOutButton } from "@/components/auth/sign-out-button";
import type { Dict } from "@/lib/i18n/dictionaries";

/**
 * Shown when a Clerk session exists but no active `profiles` row is linked to
 * it. Signing up does not grant access: an administrator must provision or
 * link the user first.
 */
export function NoAccessNotice({ dict }: { dict: Dict }) {
  return (
    <div className="grid gap-5 text-center">
      <span className="bg-destructive/10 text-destructive mx-auto grid size-12 place-items-center rounded-2xl">
        <ShieldAlert className="size-6" />
      </span>
      <div className="space-y-1.5">
        <h1 className="font-heading text-2xl font-bold">
          {dict.login.noAccessTitle}
        </h1>
        <p className="text-muted-foreground text-sm">
          {dict.login.noAccessDescription}
        </p>
      </div>
      <div className="flex justify-center">
        <SignOutButton dict={dict} />
      </div>
    </div>
  );
}
