import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";

import { redirectIfAuthenticated } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { NoAccessNotice } from "@/components/auth/no-access-notice";

export const metadata: Metadata = {
  title: {
    default: "إنشاء حساب",
    template: "%s — دار الغسيل",
  },
};

export default async function SignUpPage() {
  const [state, dict] = await Promise.all([
    redirectIfAuthenticated(),
    getDict(),
  ]);

  // Already signed in with no linked profile: creating another account would
  // not help. Show the sign-out prompt instead.
  if (state === "no_access") {
    return <NoAccessNotice dict={dict} />;
  }

  return (
    <div className="grid gap-6">
      <div className="space-y-1.5">
        <h1 className="font-heading text-2xl font-bold">{dict.signUp.title}</h1>
        <p className="text-muted-foreground text-sm">
          {dict.signUp.description}
        </p>
      </div>
      <SignUp
        routing="hash"
        signInUrl="/login"
        fallbackRedirectUrl="/onboarding"
        appearance={{
          elements: {
            rootBox: "w-full",
            card: "shadow-none border-0 bg-transparent p-0",
            headerTitle: "hidden",
            headerSubtitle: "hidden",
            footer: "hidden",
          },
        }}
      />
      <p className="text-muted-foreground text-center text-sm">
        {dict.signUp.haveAccount}{" "}
        <Link href="/login" className="text-primary font-medium hover:underline">
          {dict.signUp.signIn}
        </Link>
      </p>
    </div>
  );
}
