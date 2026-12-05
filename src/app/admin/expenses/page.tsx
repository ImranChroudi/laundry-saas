import type { Metadata } from "next";

import { CatalogPageHeader } from "@/components/admin/catalog-page-header";
import { requireOperational } from "@/lib/auth/guard";
import { requireFeature } from "@/lib/features-server";
import { fetchAccessibleBranches } from "@/lib/admin/branches";
import { getDict } from "@/lib/i18n/get-dictionary";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

import { ExpensesPanel } from "../branches/[branchId]/expenses-panel";
import { SectionError } from "../branches/[branchId]/section-error";
import type { ExpenseRow } from "../branches/[branchId]/types";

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
  const supabase = await createClient();

  const [branches, { data, error }] = await Promise.all([
    fetchAccessibleBranches(supabase, session),
    supabase
      .from("expenses")
      .select("*")
      .order("created_at", { ascending: false }),
  ]);

  if (error) {
    console.error(
      `[admin/expenses] query failed: ${formatSupabaseError(error)}`
    );
  }

  return (
    <div className="grid gap-6">
      <CatalogPageHeader
        title={dict.catalog.expensesTitle}
        description={dict.catalog.expensesDescription}
      />
      {error ? (
        <SectionError
          message={dict.branchDetail.expensesError}
          retryLabel={dict.branchDetail.retry}
        />
      ) : (
        <ExpensesPanel
          dict={dict}
          expenses={(data ?? []) as ExpenseRow[]}
          branches={branches}
        />
      )}
    </div>
  );
}
