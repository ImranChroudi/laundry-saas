import { requireBranch } from "@/lib/auth/guard";
import { assertBranchReadyForOrder } from "@/lib/attendance";
import { getEnabledFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import { listOrdersAction } from "@/actions/orders";

import { OrdersList } from "./orders-list";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const [session, dict] = await Promise.all([requireBranch(), getDict()]);

  if (!session.branch) {
    return (
      <div className="text-muted-foreground grid place-items-center py-16 text-center text-sm">
        {dict.branchHome.noBranchAssigned}
      </div>
    );
  }

  const supabase = await createClient();
  const branchId = session.branch.id;
  const features = await getEnabledFeatures(
    session.profile.organization_id,
    session.profile.role
  );

  // First page (10 orders) is fetched on the server; filtering and paging
  // after that go through listOrdersAction.
  const initial = await listOrdersAction({ page: 1 });

  // Employee phones are looked up via the auth profile that matches the
  // employee's name (the employees table stores no phone itself).
  const { data: branchAccess } = await supabase
    .from("branch_user_access")
    .select("user_id")
    .eq("branch_id", branchId);

  const userIds: string[] = (branchAccess ?? []).map((row) => row.user_id);
  const { data: staffProfiles } =
    userIds.length > 0
      ? await supabase
          .from("profiles")
          .select("full_name, phone")
          .in("id", userIds)
      : { data: [] };

  const employeePhones = Object.fromEntries(
    (staffProfiles ?? []).map((profile) => [profile.full_name, profile.phone])
  );

  // An employee registered their matricule (check-in) this branch/local day ->
  // they are allowed to add orders. Server truth, distinct from the page gate.
  const ready = await assertBranchReadyForOrder(branchId);

  return (
    <OrdersList
      dict={dict}
      initialData={
        initial.ok
          ? initial
          : { ok: true, orders: [], total: 0, page: 1, totalPages: 1 }
      }
      branchId={branchId}
      employeeId={session.profile.id}
      employeePhones={employeePhones}
      canAddOrder={ready.ok}
      features={features}
    />
  );
}