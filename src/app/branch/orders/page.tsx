import { requireBranch } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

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

  const { data: orders } = await supabase
    .from("orders")
    .select(`
      id,
      order_number,
      customer_id,
      status,
      paid,
      total_price,
      created_at,
      customers (name, phone)
    `)
    .eq("branch_id", branchId)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <OrdersList
      dict={dict}
      orders={orders ?? []}
      branchId={branchId}
    />
  );
}