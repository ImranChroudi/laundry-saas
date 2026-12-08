import "server-only";

import { hasFeature } from "@/lib/features-server";
import { createServiceClient } from "@/lib/supabase/service";

/**
 * Public online-store data.
 *
 * The storefront is read with the service-role client so unauthenticated
 * visitors can load a published catalogue. Everything returned here is
 * deliberately limited to information the laundry chose to publish.
 */

export type StoreService = {
  id: string;
  name: string;
  price: number;
};

export type PublicStore = {
  organizationId: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  city: string | null;
  openingHours: string | null;
  branchId: string | null;
  offersDelivery: boolean;
  deliveryFee: number;
  minOrder: number;
  isPublished: boolean;
};

export type StoreSettingsRow = {
  organization_id: string;
  is_published: boolean;
  display_name: string | null;
  tagline: string | null;
  description: string | null;
  logo_url: string | null;
  cover_url: string | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  city: string | null;
  opening_hours: string | null;
  default_branch_id: string | null;
  offers_delivery: boolean;
  delivery_fee: number;
  min_order: number;
};

export type StoreBranch = { id: string; name: string; is_active: boolean };

/** First active, non-deleted branch of an organization (fallback fulfilling branch). */
async function firstBranchId(organizationId: string): Promise<string | null> {
  const service = createServiceClient();
  const { data } = await service
    .from("branches")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("is_deleted", false)
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

/** Load a store only when it exists AND is published. */
export async function loadPublishedStore(
  slug: string
): Promise<PublicStore | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;

  const service = createServiceClient();
  const { data: organization } = await service
    .from("organizations")
    .select("id, name, slug")
    .eq("slug", cleanSlug)
    .maybeSingle();
  if (!organization) return null;
  if (!(await hasFeature(organization.id, "online_store"))) return null;

  const { data: settings } = await service
    .from("store_settings")
    .select("*")
    .eq("organization_id", organization.id)
    .maybeSingle();
  if (!settings?.is_published) return null;

  let branchId: string | null = null;
  if (settings.default_branch_id) {
    const { data: branch } = await service
      .from("branches")
      .select("id")
      .eq("id", settings.default_branch_id)
      .eq("organization_id", organization.id)
      .eq("is_deleted", false)
      .eq("is_active", true)
      .maybeSingle();
    branchId = branch?.id ?? null;
  }
  if (!branchId) branchId = await firstBranchId(organization.id);

  return {
    organizationId: organization.id,
    slug: organization.slug,
    name: settings.display_name?.trim() || organization.name,
    tagline: settings.tagline,
    description: settings.description,
    logoUrl: settings.logo_url,
    coverUrl: settings.cover_url,
    phone: settings.phone,
    whatsapp: settings.whatsapp,
    address: settings.address,
    city: settings.city,
    openingHours: settings.opening_hours,
    branchId,
    offersDelivery: settings.offers_delivery,
    deliveryFee: Number(settings.delivery_fee) || 0,
    minOrder: Number(settings.min_order) || 0,
    isPublished: settings.is_published,
  };
}

export async function loadStoreServices(
  branchId: string
): Promise<StoreService[]> {
  const service = createServiceClient();
  const { data } = await service
    .from("services")
    .select("id, name, price")
    .eq("branch_id", branchId)
    .eq("is_deleted", false)
    .order("name");
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    price: Number(row.price) || 0,
  }));
}

/** Admin-side loader: settings (may be null) + branches to pick from. */
export async function loadStoreAdminData(organizationId: string): Promise<{
  organizationSlug: string;
  organizationName: string;
  settings: StoreSettingsRow | null;
  branches: StoreBranch[];
}> {
  const service = createServiceClient();

  const [organizationResult, settingsResult, branchesResult] =
    await Promise.all([
      service
        .from("organizations")
        .select("name, slug")
        .eq("id", organizationId)
        .maybeSingle(),
      service
        .from("store_settings")
        .select("*")
        .eq("organization_id", organizationId)
        .maybeSingle(),
      service
        .from("branches")
        .select("id, name, is_active")
        .eq("organization_id", organizationId)
        .eq("is_deleted", false)
        .order("name"),
    ]);

  return {
    organizationSlug: organizationResult.data?.slug ?? "",
    organizationName: organizationResult.data?.name ?? "",
    settings: (settingsResult.data as StoreSettingsRow | null) ?? null,
    branches: (branchesResult.data ?? []).map((branch) => ({
      id: branch.id,
      name: branch.name,
      is_active: branch.is_active,
    })),
  };
}
