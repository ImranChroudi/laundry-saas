import { requireBranch } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

import { AddOrderForm } from "./add-order-form";

export const dynamic = "force-dynamic";

export default async function NewOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  const [session, dict, params] = await Promise.all([
    requireBranch(),
    getDict(),
    searchParams,
  ]);

  if (!session.branch) {
    return (
      <div className="text-muted-foreground grid place-items-center py-16 text-center text-sm">
        {dict.branchHome.noBranchAssigned}
      </div>
    );
  }

  const supabase = await createClient();
  const branchId = session.branch.id;
  const editOrderId = params.edit;

  // Fetch branch services
  const { data: services } = await supabase
    .from("services")
    .select("id, name, price, has_serial, serial_number")
    .eq("branch_id", branchId)
    .eq("is_deleted", false)
    .order("name");

  // Fetch branch customers for search
  const { data: customers } = await supabase
    .from("customers")
    .select("id, name, phone")
    .eq("branch_id", branchId)
    .eq("is_deleted", false)
    .order("name");

  // If editing, fetch the existing order
  let existingOrder = null;
  if (editOrderId) {
    const { data: order } = await supabase
      .from("orders")
      .select(`
        *,
        order_items (
          id,
          service_id,
          service_name,
          unit_price,
          quantity,
          serial_number,
          basket_numbers
        )
      `)
      .eq("id", editOrderId)
      .eq("branch_id", branchId)
      .single();
    existingOrder = order;
  }

  return (
    <AddOrderForm
      dict={dict}
      branchId={branchId}
      services={services ?? []}
      customers={customers ?? []}
      existingOrder={existingOrder}
      employeeId={session.profile.id}
    />
  );
}