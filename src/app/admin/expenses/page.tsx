import type { Metadata } from "next";

import { CatalogPageHeader } from "@/components/admin/catalog-page-header";
import { requireOperational } from "@/lib/auth/guard";
import {
  fetchAdminBranchOptions,
  fetchAdminExpenses,
} from "@/lib/admin/catalog";
import { requireFeature } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";

import { ExpensesPanel } from "../branches/[branchId]/expenses-panel";
import { SectionError } from "../branches/[branchId]/section-error";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "المصاريف — دار الغسيل",
};

export default async function AdminExpensesPage() {
  const [session, dict] = await Promise.all([requireOperational(), getDict()]);
  await requireFeature(session.profile.organization_id, "expenses", {
    role: session.profile.role,
  });

  const [branches, expenses] = await Promise.all([
    fetchAdminBranchOptions(session),
    fetchAdminExpenses(session),
  ]);

  return (
    <div className="grid gap-6">
      <CatalogPageHeader
        title={dict.catalog.expensesTitle}
        description={dict.catalog.expensesDescription}
      />
      {expenses.error ? (
        <SectionError
          message={dict.branchDetail.expensesError}
          retryLabel={dict.branchDetail.retry}
        />
      ) : (
        <ExpensesPanel
          dict={dict}
          expenses={expenses.rows}
          branches={branches}
        />
      )}
    </div>
  );
}
