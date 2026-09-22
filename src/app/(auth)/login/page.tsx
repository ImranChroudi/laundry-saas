import type { Metadata } from "next";

import { LoginForm } from "./login-form";

import { redirectIfAuthenticated } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";

export const metadata: Metadata = {
  title: {
    default: "تسجيل الدخول",
    template: "%s — دار الغسيل",
  },
};

export default async function LoginPage() {
  await redirectIfAuthenticated();
  const dict = await getDict();

  return (
    <div className="grid gap-6">
      <div className="space-y-1.5">
        <h1 className="font-heading text-2xl font-bold">{dict.login.title}</h1>
        <p className="text-muted-foreground text-sm">
          {dict.login.description}
        </p>
      </div>
      <LoginForm dict={dict} />
    </div>
  );
}