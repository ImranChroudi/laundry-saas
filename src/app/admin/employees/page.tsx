import type { Metadata } from "next";

import { CatalogPageHeader } from "@/components/admin/catalog-page-header";
import { requireOperational } from "@/lib/auth/guard";
import { fetchAccessibleBranches } from "@/lib/admin/branches";
import { getDict } from "@/lib/i18n/get-dictionary";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

import { EmployeesPanel } from "../branches/[branchId]/employees-panel";
import { SectionError } from "../branches/[branchId]/section-error";
import type { EmployeeRow } from "../branches/[branchId]/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "الموظفون — دار الغسيل",
};

export default async function AdminEmployeesPage() {
  const [session, dict] = await Promise.all([requireOperational(), getDict()]);
  const supabase = await createClient();

  const [branches, { data, error }] = await Promise.all([
    fetchAccessibleBranches(supabase, session),
    supabase.from("employees").select("*").order("name", { ascending: true }),
  ]);

  if (error) {
    console.error(
      `[admin/employees] query failed: ${formatSupabaseError(error)}`
    );
  }

  return (
    <div className="grid gap-6">
      <CatalogPageHeader
        title={dict.catalog.employeesTitle}
        description={dict.catalog.employeesDescription}
      />
      {error ? (
        <SectionError
          message={dict.branchDetail.employeesError}
          retryLabel={dict.branchDetail.retry}
        />
      ) : (
        <EmployeesPanel
          dict={dict}
          employees={(data ?? []) as EmployeeRow[]}
          branches={branches}
        />
      )}
    </div>
  );
}
