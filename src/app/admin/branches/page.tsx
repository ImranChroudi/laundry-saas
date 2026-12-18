import type { Metadata } from "next";

import { BranchesBoard } from "./branches-board";

import { fetchAdminBranches } from "@/lib/admin/catalog";
import { requireOperational } from "@/lib/auth/guard";
import { getOrganizationFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";

export const metadata: Metadata = {
  title: "الفروع — دار الغسيل",
};

export default async function BranchesPage() {
  const [session, dict] = await Promise.all([requireOperational(), getDict()]);

  const [branches, state] = await Promise.all([
    fetchAdminBranches(session),
    getOrganizationFeatures(session.profile.organization_id),
  ]);

  return (
    <BranchesBoard
      dict={dict}
      branches={branches.rows}
      initialError={branches.error}
      userRole={session.profile.role}
      state={state}
    />
  );
}
