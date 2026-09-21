import type { Metadata } from "next";

import { ForgotPasswordForm } from "./forgot-password-form";

import { redirectIfAuthenticated } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";

export const metadata: Metadata = {
  title: "استعادة كلمة المرور — دار الغسيل",
};

export default async function ForgotPasswordPage() {
  await redirectIfAuthenticated();
  const dict = await getDict();

  return (
    <>
      <h1 className="font-heading text-xl font-semibold">{dict.forgot.title}</h1>
      <p className="mt-1 mb-6 text-muted-foreground text-sm">
        {dict.forgot.description}
      </p>
      <ForgotPasswordForm dict={dict} />
    </>
  );
}