import type { Metadata } from "next";

import { CatalogPageHeader } from "@/components/admin/catalog-page-header";
import { requireOperational } from "@/lib/auth/guard";
import { getEnabledFeatures, requireFeature } from "@/lib/features-server";
import { fetchAccessibleBranches } from "@/lib/admin/branches";
import { getDict } from "@/lib/i18n/get-dictionary";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

import { ProductsPanel } from "../branches/[branchId]/products-panel";
import { SectionError } from "../branches/[branchId]/section-error";
import type { ProductRow } from "../branches/[branchId]/types";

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
  const features = await getEnabledFeatures(
    session.profile.organization_id,
    session.profile.role
  );
  const supabase = await createClient();

  const [branches, { data, error }] = await Promise.all([
    fetchAccessibleBranches(supabase, session),
    supabase.from("products").select("*").order("name", { ascending: true }),
  ]);

  if (error) {
    console.error(
      `[admin/products] query failed: ${formatSupabaseError(error)}`
    );
  }

  return (
    <div className="grid gap-6">
      <CatalogPageHeader
        title={dict.catalog.productsTitle}
        description={dict.catalog.productsDescription}
      />
      {error ? (
        <SectionError
          message={dict.branchDetail.productsError}
          retryLabel={dict.branchDetail.retry}
        />
      ) : (
        <ProductsPanel
          dict={dict}
          products={(data ?? []) as ProductRow[]}
          branches={branches}
          lowStockEnabled={features.includes("low_stock_alerts")}
        />
      )}
    </div>
  );
}
