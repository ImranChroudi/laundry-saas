import type { Metadata } from "next";
import Link from "next/link";

import { ResetPasswordForm } from "./reset-password-form";

import { Button } from "@/components/ui/button";
import { getDict } from "@/lib/i18n/get-dictionary";

export const metadata: Metadata = {
  title: "تعيين كلمة مرور جديدة — دار الغسيل",
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; type?: string }>;
}) {
  const params = await searchParams;
  const code = typeof params.code === "string" ? params.code : null;
  const dict = await getDict();

  if (!code) {
    return <InvalidResetLink dict={dict} />;
  }

  return (
    <>
      <h1 className="font-heading text-xl font-semibold">{dict.reset.title}</h1>
      <p className="mt-1 mb-6 text-muted-foreground text-sm">
        {dict.reset.description}
      </p>
      <ResetPasswordForm dict={dict} code={code} />
    </>
  );
}

async function InvalidResetLink({ dict }: { dict: Awaited<ReturnType<typeof getDict>> }) {
  return (
    <div className="grid gap-4 text-center">
      <p className="text-sm">{dict.reset.invalidOrExpired}</p>
      <Button asChild variant="outline" className="w-full">
        <Link href="/login">{dict.reset.backToLogin}</Link>
      </Button>
    </div>
  );
}