import { cookies } from "next/headers";

import { BillingBanner } from "@/components/billing/billing-banner";
import { BranchNav } from "@/components/branch/branch-nav";
import { requireBranch } from "@/lib/auth/guard";
import { getEnabledFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";

/**
 * Every /branch/** page sits behind the employee gate:
 * authenticated branch_employee, 2FA complete, assigned branch.
 *
 * Layout:
 *  - Mobile / tablet: branch nav becomes a top header + fixed bottom tabs.
 *  - Desktop (lg+): the sidebar is the first flex item, so it sits at the
 *    start edge of the page direction: right in Arabic (RTL) and left in
 *    French (LTR), with the content filling the rest.
 *  - The sidebar can be collapsed to icons only. The choice is stored in
 *    the `branch-sidebar` cookie and read here so there is no flash.
 *  - During the 5-day grace period a non-blocking warning banner is shown;
 *    after grace the guard redirects the employee to `/billing-blocked`.
 */
export default async function BranchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, dict, cookieStore] = await Promise.all([
    requireBranch(),
    getDict(),
    cookies(),
  ]);
  const features = await getEnabledFeatures(
    session.profile.organization_id,
    session.profile.role
  );
  const collapsed = cookieStore.get("branch-sidebar")?.value === "collapsed";

  return (
    <div className="bg-muted/20 flex min-h-dvh flex-col">
      <BillingBanner dict={dict} evaluation={session.billing} />
      <div className="flex flex-1 flex-col lg:flex-row">
        <BranchNav
          dict={dict}
          branchName={session.branch?.name ?? null}
          userName={session.profile.full_name || session.user.email || ""}
          userEmail={session.user.email ?? ""}
          features={features}
          defaultCollapsed={collapsed}
        />
        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 sm:py-8 sm:pb-24 lg:pb-10">
          {children}
        </main>
      </div>
    </div>
  );
}
