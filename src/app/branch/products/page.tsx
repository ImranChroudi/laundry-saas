import { requireBranch } from "@/lib/auth/guard";
import { requireFeature } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";

import { BranchProducts } from "./branch-products";
import { fetchBranchProducts, type BranchProductRow } from "./data";

export const dynamic = "force-dynamic";

export default async function BranchProductsPage() {
  const [session, dict] = await Promise.all([requireBranch(), getDict()]);
  await requireFeature(session.profile.organization_id, "products", {
    role: session.profile.role,
    redirectTo: "/branch",
  });

  const products: BranchProductRow[] = session.branch
    ? await fetchBranchProducts(session.branch.id)
    : [];

  return (
    <BranchProducts
      dict={dict}
      branchId={session.branch?.id ?? ""}
      products={products}
    />
  );
}
