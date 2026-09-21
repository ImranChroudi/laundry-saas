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
    <>
      <h1 className="font-heading text-xl font-semibold">{dict.login.title}</h1>
      <p className="mt-1 mb-6 text-muted-foreground text-sm">
        {dict.login.description}
      </p>
      <LoginForm dict={dict} />
    </>
  );
}