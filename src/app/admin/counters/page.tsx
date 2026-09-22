import type { Metadata } from "next";

import { CountersBoard } from "./counters-board";

import { requireAdmin } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "عدادات أرقام الطلبات — دار الغسيل",
};

export default async function OrderCountersPage() {
  await requireAdmin();
  const dict = await getDict();

  const supabase = await createClient();

  const [branchesResult, countersResult, auditResult, isSuperResult] =
    await Promise.all([
      supabase
        .from("branches")
        .select("id, name, is_active, is_deleted")
        .order("name", { ascending: true }),
      supabase
        .from("branch_order_counters")
        .select("branch_id, current_order_number")
        .order("created_at"),
      supabase
        .from("branch_order_counter_audit")
        .select(
          "id, branch_id, previous_value, new_value, created_at, changed_by"
        )
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.rpc("is_super_admin"),
    ]);

  const branches = branchesResult.data ?? [];
  const counters = countersResult.data ?? [];
  const audit = auditResult.data ?? [];
  const isSuper = isSuperResult.data === true;

  const counterByBranch = new Map(
    counters.map((c) => [c.branch_id, c.current_order_number])
  );

  const rows = branches
    .filter((b) => !b.is_deleted)
    .map((b) => ({
      branch_id: b.id,
      branch_name: b.name,
      is_active: b.is_active,
      current_order_number: counterByBranch.get(b.id) ?? 0,
    }));

  // Resolve audit actor display names (needs the full_name of the changer).
  const actorIds = [
    ...new Set(
      audit.map((a) => a.changed_by).filter((v): v is string => Boolean(v))
    ),
  ];
  const actors = new Map(
    (
      await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", actorIds.length ? actorIds : ["00000000-0000-0000-0000-000000000000"])
    ).data?.map((p) => [p.id, p.full_name]) ?? []
  );

  const auditRows = audit.map((a) => ({
    id: a.id,
    branch_id: a.branch_id,
    branch_name: branches.find((b) => b.id === a.branch_id)?.name ?? "—",
    previous_value: a.previous_value,
    new_value: a.new_value,
    created_at: a.created_at,
    changed_by_name: a.changed_by ? (actors.get(a.changed_by) ?? null) : null,
  }));

  const hasError = !![
    branchesResult.error,
    countersResult.error,
    auditResult.error,
    isSuperResult.error,
  ].find(Boolean);

  return (
    <CountersBoard
      dict={dict}
      rows={rows}
      auditRows={auditRows}
      canManage={isSuper}
      initialError={hasError ? dict.counters.genericError : null}
    />
  );
}