import { Store } from "lucide-react";
import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";

import { BranchView } from "./branch-view";
import { QuickActions } from "./quick-actions";
import type { BranchHomeProps } from "./types";

/**
 * Branch home composition.
 *
 * Server component: it only decides the layout and renders the static quick
 * actions on the server. Data is loaded by `data.ts` (cache-ready) in the
 * page, and browser-only behaviour is isolated in `branch-view.tsx`.
 */
export function BranchHome({
  dict,
  userName,
  userEmail,
  branch,
  employees,
  todayAttendance,
  products,
  features = [],
}: BranchHomeProps) {
  if (!branch) {
    return (
      <div className="grid gap-6">
        <Card>
          <CardContent className="grid place-items-center gap-2 py-10 text-center">
            <Store className="text-muted-foreground size-8" />
            <p className="text-muted-foreground text-sm">
              {dict.branchHome.noBranchAssigned}
            </p>
            <Link href="/branch" className="text-sm underline">
              {dict.branchHome.backToHome}
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <BranchView
        dict={dict}
        userName={userName}
        userEmail={userEmail}
        branch={branch}
        employees={employees}
        todayAttendance={todayAttendance}
        products={products}
        productsEnabled={features.includes("products")}
        quickActions={<QuickActions dict={dict} features={features} />}
      />
    </div>
  );
}
