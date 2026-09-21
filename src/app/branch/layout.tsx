import { requireBranch } from "@/lib/auth/guard";

/**
 * Every /branch/** page sits behind the employee gate:
 * authenticated branch_employee, 2FA complete, assigned branch.
 */
export default async function BranchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireBranch();
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-6 sm:max-w-xl">
      {children}
    </div>
  );
}