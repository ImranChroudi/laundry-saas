import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import { LockKeyhole } from "lucide-react";

import { NoAccessNotice } from "@/components/auth/no-access-notice";
import { redirectIfAuthenticated } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";

export const metadata: Metadata = {
  title: {
    default: "تسجيل الدخول",
    template: "%s — دار الغسيل",
  },
};

export default async function LoginPage() {
  const [state, dict] = await Promise.all([
    redirectIfAuthenticated(),
    getDict(),
  ]);

  if (state === "no_access") {
    return <NoAccessNotice dict={dict} />;
  }

  return (
    <div className="grid gap-6">
      <div className="flex items-center gap-3">
        <span className="bg-primary/10 text-primary ring-primary/15 grid size-11 shrink-0 place-items-center rounded-2xl ring-1">
          <LockKeyhole className="size-5" />
        </span>
        <span className="from-border via-border h-px flex-1 bg-gradient-to-r to-transparent" />
        <span className="border-border/70 bg-muted/50 text-muted-foreground rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] uppercase">
          {dict.authShell.loginBadge}
        </span>
      </div>

      <SignIn
        routing="hash"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/"
      />

      <div className="border-border/70 text-muted-foreground border-t pt-5 text-center text-sm">
        {dict.login.noAccount}{" "}
        <Link
          href="/sign-up"
          className="text-primary font-semibold hover:underline"
        >
          {dict.login.signUp}
        </Link>
      </div>
    </div>
  );
}
