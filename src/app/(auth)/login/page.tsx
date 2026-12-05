import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";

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
      <div className="space-y-1.5">
        <h1 className="font-heading text-2xl font-bold">{dict.login.title}</h1>
        <p className="text-muted-foreground text-sm">
          {dict.login.description}
        </p>
      </div>
      <SignIn
        routing="hash"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/"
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
        {dict.login.noAccount}{" "}
        <Link
          href="/sign-up"
          className="text-primary font-medium hover:underline"
        >
          {dict.login.signUp}
        </Link>
      </p>
    </div>
  );
}
