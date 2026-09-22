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
    <div className="grid gap-6">
      <div className="space-y-1.5">
        <h1 className="font-heading text-2xl font-bold">{dict.forgot.title}</h1>
        <p className="text-muted-foreground text-sm">
          {dict.forgot.description}
        </p>
      </div>
      <ForgotPasswordForm dict={dict} />
    </div>
  );
}