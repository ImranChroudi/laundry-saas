import type { Metadata } from "next";

import { listAdminsAction } from "@/actions/admins-management";
import { AdminsBoard } from "./admins-board";

import { requireAdmin } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "المسؤولون — دار الغسيل",
};

export default async function AdminsPage() {
  const session = await requireAdmin();
  const dict = await getDict();

  const supabase = await createClient();
  const { data: branches } = await supabase
    .from("branches")
    .select("id, name")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  const list = await listAdminsAction({ role: "all", status: "all", search: "" });

  return (
    <AdminsBoard
      dict={dict}
      admins={list.ok ? list.admins : []}
      branches={branches ?? []}
      currentProfileId={session.profile.id}
      initialError={list.ok ? null : list.error}
    />
  );
}