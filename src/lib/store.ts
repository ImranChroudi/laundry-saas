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
  imageUrl: string | null;
};

export type StoreProduct = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  photoUrl: string | null;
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
  branchName: string | null;
  branchAddress: string | null;
  branchMapUrl: string | null;
  branchLatitude: number | null;
  branchLongitude: number | null;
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

type StoreBranchLocation = {
  id: string;
  name: string;
  address: string | null;
  map_url: string | null;
  latitude: number | null;
  longitude: number | null;
};

/**
 * Load a live branch of the organization, optionally by id.
 *
 * Location columns arrive with migration 0037. Until that migration is
 * applied the query fails, so we retry with the minimal payload to keep the
 * storefront usable instead of hiding the whole catalogue.
 */
async function loadBranchLocation(
  organizationId: string,
  branchId?: string | null
): Promise<StoreBranchLocation | null> {
  const service = createServiceClient();

  async function query(columns: string) {
    if (branchId) {
      const { data, error } = await service
        .from("branches")
        .select(columns)
        .eq("id", branchId)
        .eq("organization_id", organizationId)
        .eq("is_deleted", false)
        .eq("is_active", true)
        .maybeSingle();
      if (!error && data) {
        return data as unknown as StoreBranchLocation;
      }
    }

    const { data } = await service
      .from("branches")
      .select(columns)
      .eq("organization_id", organizationId)
      .eq("is_deleted", false)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    return (data as unknown as StoreBranchLocation | null) ?? null;
  }

  const full = await query(
    "id, name, address, map_url, latitude, longitude"
  );
  if (full) return full;

  const minimal = await query("id, name");
  if (!minimal) return null;
  return {
    id: minimal.id,
    name: minimal.name,
    address: null,
    map_url: null,
    latitude: null,
    longitude: null,
  };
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

  const branch = await loadBranchLocation(
    organization.id,
    settings.default_branch_id
  );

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
    branchId: branch?.id ?? null,
    branchName: branch?.name ?? null,
    branchAddress: branch?.address ?? null,
    branchMapUrl: branch?.map_url ?? null,
    branchLatitude: branch?.latitude != null ? Number(branch.latitude) : null,
    branchLongitude: branch?.longitude != null ? Number(branch.longitude) : null,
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
  const { data, error } = await service
    .from("services")
    .select("id, name, price, image_url")
    .eq("branch_id", branchId)
    .eq("is_deleted", false)
    .eq("show_in_store", true)
    .order("name");

  // Before migration 0037 the visibility/image columns do not exist yet.
  // Fall back to the whole catalogue so the store keeps working.
  if (error) {
    const { data: legacy } = await service
      .from("services")
      .select("id, name, price")
      .eq("branch_id", branchId)
      .eq("is_deleted", false)
      .order("name");
    return (legacy ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      price: Number(row.price) || 0,
      imageUrl: null,
    }));
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    price: Number(row.price) || 0,
    imageUrl: row.image_url,
  }));
}

export async function loadStoreProducts(
  branchId: string
): Promise<StoreProduct[]> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("products")
    .select("id, name, price, quantity, photo_url")
    .eq("branch_id", branchId)
    .eq("is_deleted", false)
    .eq("show_in_store", true)
    .order("name");

  // Products are opt-in, so before migration 0037 we simply show none.
  if (error) return [];

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    price: Number(row.price) || 0,
    quantity: Number(row.quantity) || 0,
    photoUrl: row.photo_url,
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
