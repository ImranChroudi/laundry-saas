import type { Metadata } from "next";

import { requireSuperAdminArea } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { listUsersAction } from "@/super-admin";
import { createClient } from "@/lib/supabase/server";
import { UsersBoard } from "@/super-admin/components";

export const metadata: Metadata = {
  title: "إدارة المستخدمين — دار الغسيل",
};

export default async function UsersPage() {
  await requireSuperAdminArea();
  const dict = await getDict();

  const supabase = await createClient();
  const { data: branches } = await supabase
    .from("branches")
    .select("id, name, is_active")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  const result = await listUsersAction();

  return (
    <UsersBoard
      dict={dict}
      users={result.ok ? result.users : []}
      branches={branches ?? []}
      initialError={result.ok ? null : result.error}
    />
  );
}
