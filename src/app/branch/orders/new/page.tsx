import { requireBranch } from "@/lib/auth/guard";
import { assertBranchReadyForOrder } from "@/lib/attendance";
import { getEnabledFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getBranchOrderFormCustomers } from "@/services/customers.service";
import { getOrderForEdit } from "@/services/orders.service";
import {
  getBranchOrderFormCategories,
  getBranchOrderFormServices,
} from "@/services/services.service";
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

  // Branch catalog: only live services, grouped by their categories.
  const { rows: services } = await getBranchOrderFormServices(branchId);
  const { rows: categories } = await getBranchOrderFormCategories(branchId);

  // Branch customers to search over when picking the order's customer.
  const { rows: customers } = await getBranchOrderFormCustomers(branchId);

  // When editing, load the existing order with its line items.
  const existingOrder = editOrderId
    ? await getOrderForEdit(editOrderId, branchId)
    : null;

  return (
    <AddOrderForm
      dict={dict}
      branchId={branchId}
      services={services}
      categories={categories}
      customers={customers}
      existingOrder={existingOrder}
      employeeId={session.profile.id}
      features={features}
    />
  );
}