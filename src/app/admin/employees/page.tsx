import type { Metadata } from "next";

import { CatalogPageHeader } from "@/components/admin/catalog-page-header";
import { requireOperational } from "@/lib/auth/guard";
import {
  fetchAdminBranchOptions,
  fetchAdminEmployees,
} from "@/lib/admin/catalog";
import { getDict } from "@/lib/i18n/get-dictionary";

import { EmployeesPanel } from "../branches/[branchId]/employees-panel";
import { SectionError } from "../branches/[branchId]/section-error";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "الموظفون — دار الغسيل",
};

export default async function AdminEmployeesPage() {
  const [session, dict] = await Promise.all([requireOperational(), getDict()]);

  const [branches, employees] = await Promise.all([
    fetchAdminBranchOptions(session),
    fetchAdminEmployees(session),
  ]);

  return (
    <div className="grid gap-6">
      <CatalogPageHeader
        title={dict.catalog.employeesTitle}
        description={dict.catalog.employeesDescription}
      />
      {employees.error ? (
        <SectionError
          message={dict.branchDetail.employeesError}
          retryLabel={dict.branchDetail.retry}
        />
      ) : (
        <EmployeesPanel
          dict={dict}
          employees={employees.rows}
          branches={branches}
        />
      )}
    </div>
  );
}
