import type { Metadata } from "next";

import { CatalogPageHeader } from "@/components/admin/catalog-page-header";
import { requireOperational } from "@/lib/auth/guard";
import {
  fetchAdminBranchOptions,
  fetchAdminServiceCategories,
  fetchAdminServices,
} from "@/lib/admin/catalog";
import { getEnabledFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";

import { SectionError } from "../branches/[branchId]/section-error";
import { ServicesPanel } from "../branches/[branchId]/services-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "الخدمات — دار الغسيل",
};

export default async function AdminServicesPage() {
  const [session, dict] = await Promise.all([requireOperational(), getDict()]);

  const [features, branches, services, categories] = await Promise.all([
    getEnabledFeatures(session.profile.organization_id, session.profile.role),
    fetchAdminBranchOptions(session),
    fetchAdminServices(session),
    fetchAdminServiceCategories(session),
  ]);

  return (
    <div className="grid gap-6">
      <CatalogPageHeader
        title={dict.catalog.servicesTitle}
        description={dict.catalog.servicesDescription}
      />
      {services.error ? (
        <SectionError
          message={dict.branchDetail.servicesError}
          retryLabel={dict.branchDetail.retry}
        />
      ) : (
        <ServicesPanel
          dict={dict}
          services={services.rows}
          categories={categories.rows}
          branches={branches}
          enabledFeatures={features}
        />
      )}
    </div>
  );
}
