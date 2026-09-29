import { requireBranch } from "@/lib/auth/guard";
import { assertBranchReadyForOrder } from "@/lib/attendance";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

import { OrdersList } from "./orders-list";

export const dynamic = "force-dynamic";

type OrderRow = {
  id: string;
  order_number: number;
  customer_id: string | null;
  status: string;
  paid: boolean;
  payment_method: string | null;
  subtotal: number;
  total_price: number;
  delivery: boolean;
  delivery_price: number;
  delivery_address: string | null;
  created_at: string;
  updated_at: string | null;
  completed_at: string | null;
  customer_warned_at: string | null;
  customers: { name: string; phone: string | null; customer_number: number } | null;
  employees: { name: string } | null;
  order_items: Array<{
    id: string;
    service_name: string;
    unit_price: number;
    quantity: number;
    serial_number: number | null;
    basket_numbers: string[] | null;
  }> | null;
};

function annotateOrderAge(orders: OrderRow[]) {
  const now = Date.now();
  return orders.map((order) => ({
    ...order,
    is_old: now - new Date(order.created_at).getTime() > 30 * 24 * 60 * 60 * 1000,
    days_old: Math.max(
      1,
      Math.floor(
        (now - new Date(order.created_at).getTime()) / (24 * 60 * 60 * 1000)
      )
    ),
  }));
}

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
      payment_method,
      subtotal,
      total_price,
      delivery,
      delivery_price,
      delivery_address,
      created_at,
      updated_at,
      completed_at,
      customer_warned_at,
      customers (name, phone, customer_number),
      employees (name),
      order_items (
        id,
        service_name,
        unit_price,
        quantity,
        serial_number,
        basket_numbers
      )
    `)
    .eq("branch_id", branchId)
    .eq("is_deleted", false)
    .neq("status", "completed")
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(50);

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

  const annotatedOrders = annotateOrderAge(orders ?? []);

  // An employee registered their matricule (check-in) this branch/local day ->
  // they are allowed to add orders. Server truth, distinct from the page gate.
  const ready = await assertBranchReadyForOrder(branchId);

  return (
    <OrdersList
      dict={dict}
      orders={annotatedOrders}
      branchId={branchId}
      employeeId={session.profile.id}
      employeePhones={employeePhones}
      canAddOrder={ready.ok}
    />
  );
}