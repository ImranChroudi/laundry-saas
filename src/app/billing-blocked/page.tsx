import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { Button } from "@/components/ui/button";
import {
  resolveSessionProfile,
  getProfileBillingEvaluation,
  roleHomePath,
} from "@/lib/auth/guard";
import { canAccessDashboard } from "@/lib/auth/roles";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "الحساب موقوف — دار الغسيل",
};

/**
 * Blocked screen for organization members without billing access (branch
 * staff, accountants). Organization admins are redirected to `/admin/billing`
 * so they can complete the payment themselves.
 */
export default async function BillingBlockedPage() {
  const [session, dict, lang] = await Promise.all([
    resolveSessionProfile(),
    getDict(),
    getLang(),
  ]);

  if (!session) redirect("/login");

  if (session.profile.role === "super_admin") redirect("/super-admin");

  const billing = getProfileBillingEvaluation(session.profile);
  if (!billing.isBlocked) {
    redirect(roleHomePath(session.profile.role));
  }

  if (canAccessDashboard(session.profile.role)) {
    redirect("/admin/billing?blocked=1");
  }

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="bg-muted/30 flex min-h-dvh items-center justify-center px-4 py-10"
    >
      <div className="bg-card shadow-card w-full max-w-md rounded-2xl p-6 text-center ring-1 ring-foreground/[0.06] sm:p-8">
        <span className="bg-destructive/10 text-destructive mx-auto grid size-14 place-items-center rounded-2xl">
          <ShieldAlert className="size-7" />
        </span>
        <h1 className="font-heading mt-4 text-xl font-bold">
          {dict.billing.blockedPageTitle}
        </h1>
        <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
          {dict.billing.blockedPageDescription}
        </p>
        <p className="text-muted-foreground mt-3 text-xs leading-relaxed">
          {dict.billing.blockedPageContact}
        </p>
        <div className="mt-6 flex flex-col items-center gap-2">
          <SignOutButton dict={dict} />
          <Button asChild variant="ghost" size="sm">
            <Link href="/">{dict.authShell.backHome}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
