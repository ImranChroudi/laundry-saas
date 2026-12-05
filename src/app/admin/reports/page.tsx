import type { Metadata } from "next";

import { requireOperational } from "@/lib/auth/guard";
import { requireFeature } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

import { ReportsPage } from "./reports-page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "التقارير والإحصائيات — دار الغسيل",
};

export default async function AdminReportsPage() {
  const [session, dict] = await Promise.all([
    requireOperational(),
    getDict(),
  ]);
  await requireFeature(session.profile.organization_id, "reports", {
    role: session.profile.role,
  });

  const supabase = await createClient();
  const scope = session.access.branchScope;

  let query = supabase
    .from("branches")
    .select("id, name")
    .is("deleted_at", null);
  if (!scope.isGlobal) {
    query = query.in("id", scope.branchIds.length ? scope.branchIds : ["00000000-0000-0000-0000-000000000000"]);
  }

  const { data: branches } = await query.order("name", { ascending: true });

  return (
    <ReportsPage
      dict={dict}
      branches={(branches ?? []) as { id: string; name: string }[]}
      isGlobal={scope.isGlobal}
    />
  );
}