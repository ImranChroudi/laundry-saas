import type { Metadata } from "next";

import { VerifyForm } from "./verify-form";

import { requirePendingVerification } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";

export const metadata: Metadata = {
  title: "رمز التحقق — دار الغسيل",
};

function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  const maskedName =
    name.length <= 2 ? name.charAt(0) + "*" : name.slice(0, 2) + "*".repeat(name.length - 2);
  return `${maskedName}@${domain}`;
}

export default async function VerifyPage() {
  const { email } = await requirePendingVerification();
  const dict = await getDict();

  return (
    <>
      <h1 className="font-heading text-xl font-semibold">{dict.verify.title}</h1>
      <p className="mt-1 mb-6 text-muted-foreground text-sm">
        {dict.verify.description}{" "}
        <span dir="ltr" className="font-medium">
          {maskEmail(email)}
        </span>
      </p>
      <VerifyForm dict={dict} />
    </>
  );
}