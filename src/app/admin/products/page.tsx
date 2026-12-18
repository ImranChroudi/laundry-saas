import type { Metadata } from "next";

import { CatalogPageHeader } from "@/components/admin/catalog-page-header";
import { requireOperational } from "@/lib/auth/guard";
import {
  fetchAdminBranchOptions,
  fetchAdminProducts,
} from "@/lib/admin/catalog";
import { getEnabledFeatures, requireFeature } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";

import { ProductsPanel } from "../branches/[branchId]/products-panel";
import { SectionError } from "../branches/[branchId]/section-error";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "المنتجات — دار الغسيل",
};

export default async function AdminProductsPage() {
  const [session, dict] = await Promise.all([requireOperational(), getDict()]);
  await requireFeature(session.profile.organization_id, "products", {
    role: session.profile.role,
  });

  const [features, branches, products] = await Promise.all([
    getEnabledFeatures(session.profile.organization_id, session.profile.role),
    fetchAdminBranchOptions(session),
    fetchAdminProducts(session),
  ]);

  return (
    <div className="grid gap-6">
      <CatalogPageHeader
        title={dict.catalog.productsTitle}
        description={dict.catalog.productsDescription}
      />
      {products.error ? (
        <SectionError
          message={dict.branchDetail.productsError}
          retryLabel={dict.branchDetail.retry}
        />
      ) : (
        <ProductsPanel
          dict={dict}
          products={products.rows}
          branches={branches}
          enabledFeatures={features}
          lowStockEnabled={features.includes("low_stock_alerts")}
        />
      )}
    </div>
  );
}
