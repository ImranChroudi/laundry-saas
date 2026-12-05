import { requireBranch } from "@/lib/auth/guard";
import { assertBranchReadyForOrder } from "@/lib/attendance";
import { getEnabledFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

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

  const branchId = session.branch.id;
  const features = await getEnabledFeatures(
    session.profile.organization_id,
    session.profile.role
  );

  // An employee must register their matricule (check-in) before adding orders.
  // Blocked before any data (services/customers/order) is fetched.
  const ready = await assertBranchReadyForOrder(branchId);
  if (!ready.ok) {
    const missingPresence = ready.reason === "NO_EMPLOYEE_PRESENT";
    return (
      <div className="grid min-h-[60dvh] place-items-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="grid place-items-center gap-3 py-10 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive">
              <TriangleAlert className="size-6" />
            </span>
            <h1 className="font-heading text-lg font-semibold">
              {missingPresence
                ? dict.orders.matriculeRequiredTitle
                : dict.orders.genericError}
            </h1>
            <p className="text-muted-foreground text-sm">
              {missingPresence
                ? dict.orders.matriculeRequiredDescription
                : dict.orders.genericError}
            </p>
            <Button asChild variant="outline">
              <Link href="/branch">{dict.orders.backToHome}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const editOrderId = params.edit;

  const supabase = await createClient();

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
    .select("id, name, phone, customer_number")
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
      features={features}
    />
  );
}