import { BranchNav } from "@/components/branch/branch-nav";
import { requireBranch } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";

/**
 * Every /branch/** page sits behind the employee gate:
 * authenticated branch_employee, 2FA complete, assigned branch.
 */
export default async function BranchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, dict] = await Promise.all([requireBranch(), getDict()]);
  return (
    <div className="flex min-h-dvh flex-col">
      <BranchNav dict={dict} branchName={session.branch?.name ?? null} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}