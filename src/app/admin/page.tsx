import type { Metadata } from "next";
import { Building2, CircleCheckBig, CircleX, MoveRight, Sparkles } from "lucide-react";
import Link from "next/link";

import { requireAdmin } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "لوحة التحكم — دار الغسيل",
};

type BranchSummary = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  is_deleted: boolean;
};

export default async function AdminPage() {
  const { profile } = await requireAdmin();
  const dict = await getDict();

  const supabase = await createClient();
  const { data: branches } = await supabase
    .from("branches")
    .select("id, name, email, phone, is_active, is_deleted")
    .order("created_at", { ascending: false })
    .limit(6);

  const all = (branches ?? []) as BranchSummary[];
  const activeCount = all.filter((b) => b.is_active && !b.is_deleted).length;
  const inactiveCount = all.filter((b) => !b.is_active && !b.is_deleted).length;
  const deletedCount = all.filter((b) => b.is_deleted).length;

  return (
    <div className="grid gap-6">
      <div className="animate-fade-in-up flex flex-col gap-1">
        <p className="text-muted-foreground text-sm">{dict.branchHome.greeting},</p>
        <h1 className="font-heading text-2xl font-bold">
          {profile.full_name || dict.common.navDashboard}
        </h1>
        <p className="text-muted-foreground text-sm">
          {dict.branches.description}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="animate-fade-in-up bg-gradient-to-br from-primary/8 to-transparent transition-shadow hover:shadow-card-hover">
          <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-3">
            <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
              <Building2 className="size-5" />
            </span>
            <CardTitle className="text-muted-foreground text-sm font-medium">
              {dict.branches.title}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">{all.length}</p>
          </CardContent>
        </Card>

        <Card
          className="animate-fade-in-up bg-gradient-to-br from-success/8 to-transparent transition-shadow hover:shadow-card-hover"
          style={{ animationDelay: "60ms" }}
        >
          <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-3">
            <span className="grid size-10 place-items-center rounded-xl bg-success/10 text-success">
              <CircleCheckBig className="size-5" />
            </span>
            <CardTitle className="text-muted-foreground text-sm font-medium">
              {dict.branches.active}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">{activeCount}</p>
          </CardContent>
        </Card>

        <Card
          className="animate-fade-in-up bg-gradient-to-br from-warning/10 to-transparent transition-shadow hover:shadow-card-hover"
          style={{ animationDelay: "120ms" }}
        >
          <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-3">
            <span className="grid size-10 place-items-center rounded-xl bg-warning/15 text-warning-foreground">
              <CircleX className="size-5" />
            </span>
            <CardTitle className="text-muted-foreground text-sm font-medium">
              {dict.branches.status}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">
              {inactiveCount}
              {deletedCount > 0 ? (
                <span className="text-muted-foreground ms-2 text-sm font-normal">
                  +{deletedCount} {dict.branches.deleted}
                </span>
              ) : null}
            </p>
          </CardContent>
        </Card>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-heading flex items-center gap-2 text-lg font-semibold">
            <Sparkles className="text-primary size-4" />
            {dict.branches.title}
          </h2>
          <Link
            href="/admin/branches"
            className="text-primary flex items-center gap-1 text-sm font-medium hover:underline"
          >
            {dict.common.details}
            <MoveRight className="size-4 rtl:rotate-180" />
          </Link>
        </div>

        {all.length === 0 ? (
          <Card>
            <CardContent className="text-muted-foreground grid place-items-center py-10 text-sm">
              {dict.branches.emptyAdd}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {all.map((b, i) => (
              <Link key={b.id} href={`/admin/branches/${b.id}`} className="group">
                <Card
                  size="sm"
                  className="animate-fade-in-up transition-all hover:shadow-card-hover group-hover:-translate-y-0.5"
                  style={{ animationDelay: `${Math.min(i, 5) * 40}ms` }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary/10 text-secondary">
                        <Building2 className="size-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{b.name}</p>
                        <p className="text-muted-foreground truncate text-xs" dir="ltr">
                          {b.email}
                        </p>
                      </div>
                    </div>
                    <Badge variant={b.is_deleted ? "destructive" : b.is_active ? "success" : "warning"}>
                      {b.is_deleted
                        ? dict.branches.deleted
                        : b.is_active
                          ? dict.branches.active
                          : dict.branches.inactive}
                    </Badge>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}