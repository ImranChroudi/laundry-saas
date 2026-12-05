import type { Metadata } from "next";

import { BranchesBoard } from "./branches-board";

import { requireOperational } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "الفروع — دار الغسيل",
};

export default async function BranchesPage() {
  const session = await requireOperational();
  const dict = await getDict();

  const supabase = await createClient();
  const scope = session.access.branchScope;

  let query = supabase
    .from("branches")
    .select(
      "id, name, email, phone, is_active, is_deleted, deleted_at, last_login, last_logout, created_at, updated_at, cash_balance, timezone"
    );

  if (!scope.isGlobal) {
    query = query.in(
      "id",
      scope.branchIds.length
        ? scope.branchIds
        : ["00000000-0000-0000-0000-000000000000"]
    );
  }

  const { data, error } = await query.order("created_at", {
    ascending: false,
  });

  if (error) {
    console.error(
      `[admin/branches] page query failed: ${formatSupabaseError(error)}`
    );
  }

  return (
    <BranchesBoard
      dict={dict}
      branches={data ?? []}
      initialError={error?.message ?? null}
      userRole={session.profile.role}
    />
  );
}