import type { Metadata } from "next";

import { requireSuperAdminArea } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getBranchSummaries } from "@/services/branches.service";
import { listUsersAction } from "@/super-admin";
import { UsersBoard } from "@/super-admin/components";

export const metadata: Metadata = {
  title: "إدارة المستخدمين — دار الغسيل",
};

export default async function UsersPage() {
  await requireSuperAdminArea();
  const dict = await getDict();

  const { rows: branches } = await getBranchSummaries();

  const result = await listUsersAction();

  return (
    <UsersBoard
      dict={dict}
      users={result.ok ? result.users : []}
      branches={branches}
      initialError={result.ok ? null : result.error}
    />
  );
}
