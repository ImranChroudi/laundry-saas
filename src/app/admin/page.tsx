import type { Metadata } from "next";

import { requireAdmin } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "لوحة التحكم — دار الغسيل",
};

export default async function AdminPage() {
  const { profile } = await requireAdmin();

  return (
    <div className="grid gap-4">
      <h1 className="font-heading text-xl font-semibold">لوحة التحكم</h1>
      <p className="text-muted-foreground text-sm">
        مرحباً {profile.full_name || "بالعالم"} — هذه الصفحة محمية بواسطة
        تسجيل الدخول والتحقق المكوَّن من خطوتين.
      </p>
    </div>
  );
}