import type { Metadata } from "next";
import { Building2, Landmark, ShoppingBag, Users } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { requireSuperAdminArea } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getSuperAdminOverview } from "@/super-admin";
import { SuperAdminOverview } from "@/super-admin/components";

export const metadata: Metadata = {
  title: "الإدارة العامة — دار الغسيل",
};

export default async function SuperAdminPage() {
  const session = await requireSuperAdminArea();
  const [dict, overview] = await Promise.all([
    getDict(),
    getSuperAdminOverview(),
  ]);

  const stats = [
    {
      key: "organizations",
      label: dict.superAdmin.totalOrganizations,
      value: overview.organizations.length,
      icon: Landmark,
    },
    {
      key: "users",
      label: dict.superAdmin.totalUsers,
      value: overview.users.length,
      icon: Users,
    },
    {
      key: "branches",
      label: dict.superAdmin.totalBranches,
      value: overview.organizations.reduce(
        (sum, organization) => sum + organization.branchCount,
        0
      ),
      icon: Building2,
    },
    {
      key: "orders",
      label: dict.superAdmin.totalOrders,
      value: overview.organizations.reduce(
        (sum, organization) => sum + organization.orderCount,
        0
      ),
      icon: ShoppingBag,
    },
  ];

  return (
    <div className="grid gap-6">
      <div className="space-y-1">
        <h1 className="font-heading text-2xl font-bold">
          {dict.superAdmin.title}
        </h1>
        <p className="text-muted-foreground text-sm">
          {dict.superAdmin.description}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(({ key, label, value, icon: Icon }) => (
          <Card key={key}>
            <CardContent className="flex items-center gap-3 py-4">
              <span className="bg-primary/10 text-primary grid size-10 place-items-center rounded-xl">
                <Icon className="size-5" />
              </span>
              <div>
                <p className="text-muted-foreground text-xs">{label}</p>
                <p className="font-heading text-xl font-bold tabular-nums">
                  {value}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <SuperAdminOverview
        dict={dict}
        organizations={overview.organizations}
        users={overview.users}
        plans={overview.plans}
        currentOrgId={session.profile.organization_id}
      />
    </div>
  );
}
