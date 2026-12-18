import { requireBranch } from "@/lib/auth/guard";
import { branchLocalDate } from "@/lib/dates";
import { getEnabledFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";

import { BranchHome } from "./branch-home";
import { loadBranchHomeData } from "./branch-home/data";

export const dynamic = "force-dynamic";

export default async function BranchHomePage() {
  const [session, dict] = await Promise.all([requireBranch(), getDict()]);
  const features = await getEnabledFeatures(
    session.profile.organization_id,
    session.profile.role
  );

  // Reads live in `branch-home/data.ts`: plain arguments, no request APIs, so
  // the loader can be annotated with `"use cache"` once `cacheComponents` is
  // enabled without touching this page.
  const { todayAttendance, products } = session.branch
    ? await loadBranchHomeData(
        session.branch.id,
        branchLocalDate(session.branch.timezone ?? "UTC")
      )
    : { todayAttendance: [], products: [] };

  return (
    <BranchHome
      dict={dict}
      userName={session.profile.full_name || session.user.email || ""}
      userEmail={session.user.email ?? ""}
      branch={session.branch}
      employees={session.employees}
      todayAttendance={todayAttendance}
      products={products}
      features={features}
    />
  );
}
