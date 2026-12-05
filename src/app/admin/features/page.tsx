import type { Metadata } from "next";

import { requireOperational } from "@/lib/auth/guard";
import { getOrganizationFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";

import { FeaturesBoard } from "./features-board";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "الميزات — دار الغسيل",
};

export default async function AdminFeaturesPage() {
  const [session, dict] = await Promise.all([
    requireOperational(),
    getDict(),
  ]);
  const state = await getOrganizationFeatures(session.profile.organization_id);

  return (
    <FeaturesBoard
      dict={dict}
      planName={state.planName}
      planFeatures={state.planFeatures}
      enabled={state.enabled}
      configured={state.configured}
    />
  );
}
