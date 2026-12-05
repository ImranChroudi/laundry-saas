import type { Metadata } from "next";

import { CatalogPageHeader } from "@/components/admin/catalog-page-header";
import { requireOperational } from "@/lib/auth/guard";
import { fetchAccessibleBranches } from "@/lib/admin/branches";
import { getDict } from "@/lib/i18n/get-dictionary";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

import { SectionError } from "../branches/[branchId]/section-error";
import { ServicesPanel } from "../branches/[branchId]/services-panel";
import type { ServiceRow } from "../branches/[branchId]/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "الخدمات — دار الغسيل",
};

export default async function AdminServicesPage() {
  const [session, dict] = await Promise.all([requireOperational(), getDict()]);
  const supabase = await createClient();

  const [branches, { data, error }] = await Promise.all([
    fetchAccessibleBranches(supabase, session),
    supabase.from("services").select("*").order("name", { ascending: true }),
  ]);

  if (error) {
    console.error(
      `[admin/services] query failed: ${formatSupabaseError(error)}`
    );
  }

  return (
    <div className="grid gap-6">
      <CatalogPageHeader
        title={dict.catalog.servicesTitle}
        description={dict.catalog.servicesDescription}
      />
      {error ? (
        <SectionError
          message={dict.branchDetail.servicesError}
          retryLabel={dict.branchDetail.retry}
        />
      ) : (
        <ServicesPanel
          dict={dict}
          services={(data ?? []) as ServiceRow[]}
          branches={branches}
        />
      )}
    </div>
  );
}
