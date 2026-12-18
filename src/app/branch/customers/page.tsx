import type { Metadata } from "next";

import { requireBranch } from "@/lib/auth/guard";
import { requireFeature } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import {
  getBranchCustomers,
  type BranchCustomerRow,
} from "@/services/customers.service";
import { CustomersBoard } from "./customers-board";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "العملاء — غسيل ملابس",
};

export default async function CustomersPage() {
  const [session, dict] = await Promise.all([requireBranch(), getDict()]);
  await requireFeature(session.profile.organization_id, "customers", {
    role: session.profile.role,
    redirectTo: "/branch",
  });

  let customers: BranchCustomerRow[] = [];

  if (session.branch) {
    const { rows } = await getBranchCustomers(session.branch.id);
    customers = rows;
  }

  return (
    <CustomersBoard dict={dict} customers={customers} />
  );
}
