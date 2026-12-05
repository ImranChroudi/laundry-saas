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
 *  - Desktop (lg+): a left sidebar (aside) next to the content, achieved
 *    by ordering the content first so it starts from the right (RTL) and
 *    the sidebar settles at the left edge.
 */
export default async function BranchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, dict] = await Promise.all([requireBranch(), getDict()]);
  const features = await getEnabledFeatures(
    session.profile.organization_id,
    session.profile.role
  );

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <main className="order-2 mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 py-6 pb-24 sm:px-6 sm:py-8 sm:pb-24 lg:order-first lg:pb-8">
        {children}
      </main>
      <BranchNav
        dict={dict}
        branchName={session.branch?.name ?? null}
        features={features}
      />
    </div>
  );
}