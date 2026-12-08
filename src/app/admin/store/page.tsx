import type { Metadata } from "next";
import Link from "next/link";
import { Lock, SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireOperational } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import { hasFeature } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import { loadStoreAdminData } from "@/lib/store";

import { StoreSettingsBoard } from "./store-settings-board";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "المتجر الإلكتروني — دار الغسيل",
};

export default async function AdminStorePage() {
  const session = await requireOperational();
  const dict = await getDict();
  const organizationId = session.profile.organization_id;

  const enabled =
    session.profile.role === ROLE.SUPER_ADMIN ||
    (await hasFeature(organizationId, "online_store"));

  if (!enabled) {
    return (
      <div className="grid min-h-[60dvh] place-items-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="grid place-items-center gap-3 py-10 text-center">
            <span className="bg-warning/15 text-warning-foreground grid size-12 place-items-center rounded-full">
              <Lock className="size-6" />
            </span>
            <h1 className="font-heading text-lg font-semibold">
              {dict.store.admin.featureLockedTitle}
            </h1>
            <p className="text-muted-foreground text-sm">
              {dict.store.admin.featureLockedDescription}
            </p>
            <Button asChild variant="outline">
              <Link href="/admin/features">
                <SlidersHorizontal className="size-4" />
                {dict.store.admin.goToFeatures}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const data = await loadStoreAdminData(organizationId);

  return (
    <StoreSettingsBoard
      dict={dict}
      organizationSlug={data.organizationSlug}
      organizationName={data.organizationName}
      settings={data.settings}
      branches={data.branches}
    />
  );
}
