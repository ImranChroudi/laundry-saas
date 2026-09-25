import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { listUsersAction } from "@/actions/users";
import { UsersBoard } from "./users-board";

import { ROLE } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "إدارة المستخدمين — دار الغسيل",
};

export default async function UsersPage() {
  const session = await requireAdmin();
  if (session.profile.role !== ROLE.SUPER_ADMIN) {
    redirect("/admin");
  }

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