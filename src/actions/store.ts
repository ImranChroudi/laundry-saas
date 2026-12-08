"use server";

import { revalidatePath } from "next/cache";

import { requireOperational } from "@/lib/auth/guard";
import { ROLE } from "@/lib/auth/roles";
import { hasFeature } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import { findCustomerMatchByPhone, normalizeMoroccanPhone } from "@/lib/phone";
import { loadPublishedStore, loadStoreServices } from "@/lib/store";
import { createServiceClient } from "@/lib/supabase/service";
import {
  onlineOrderSchema,
  storeSettingsSchema,
  trackOrderSchema,
} from "@/lib/validators/store";

export type StoreActionResult = { ok: true } | { ok: false; error: string };

// ── Admin: save store settings ───────────────────────────────────────────────

export async function saveStoreSettingsAction(
  input: unknown
): Promise<StoreActionResult> {
  const dict = await getDict();
  const session = await requireOperational();

  if (
    session.profile.role !== ROLE.SUPER_ADMIN &&
    !(await hasFeature(session.profile.organization_id, "online_store"))
  ) {
    return { ok: false, error: dict.store.admin.featureLockedDescription };
  }

  const parsed = storeSettingsSchema(dict).safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    // Zod's URL refine uses an English message; prefer the localized fallback.
    const message =
      issue?.message && issue.message !== "Invalid input"
        ? issue.message
        : dict.store.admin.genericError;
    return { ok: false, error: message };
  }

  const service = createServiceClient();
  const organizationId = session.profile.organization_id;

  if (parsed.data.defaultBranchId) {
    const { data: branch } = await service
      .from("branches")
      .select("id")
      .eq("id", parsed.data.defaultBranchId)
      .eq("organization_id", organizationId)
      .eq("is_deleted", false)
      .maybeSingle();
    if (!branch) {
      return { ok: false, error: dict.store.admin.branchRequired };
    }
  }

  const { error } = await service.from("store_settings").upsert(
    {
      organization_id: organizationId,
      is_published: parsed.data.isPublished,
      display_name: parsed.data.displayName?.trim() || null,
      tagline: parsed.data.tagline?.trim() || null,
      description: parsed.data.description?.trim() || null,
      logo_url: parsed.data.logoUrl?.trim() || null,
      cover_url: parsed.data.coverUrl?.trim() || null,
      phone: parsed.data.phone?.trim() || null,
      whatsapp: parsed.data.whatsapp?.trim() || null,
      address: parsed.data.address?.trim() || null,
      city: parsed.data.city?.trim() || null,
      opening_hours: parsed.data.openingHours?.trim() || null,
      default_branch_id: parsed.data.defaultBranchId || null,
      offers_delivery: parsed.data.offersDelivery,
      delivery_fee: parsed.data.deliveryFee,
      min_order: parsed.data.minOrder,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "organization_id" }
  );

  if (error) {
    console.error("[store] save settings failed:", error);
    return { ok: false, error: dict.store.admin.genericError };
  }

  const { data: organization } = await service
    .from("organizations")
    .select("slug")
    .eq("id", organizationId)
    .maybeSingle();

  revalidatePath("/admin/store");
  if (organization?.slug) revalidatePath(`/store/${organization.slug}`);

  return { ok: true };
}

// ── Public: create an online order request ───────────────────────────────────

export type OnlineOrderResult =
  | { ok: true; orderNumber: number; normalizedPhone: string }
  | { ok: false; error: string };

export async function createOnlineOrderAction(
  input: unknown
): Promise<OnlineOrderResult> {
  console.log(input)
  const dict = await getDict();
  const publicDict = dict.store.public;
  const parsed = onlineOrderSchema(dict).safeParse(input);
  console.log(parsed)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const store = await loadPublishedStore(parsed.data.slug);
  if (!store || !store.branchId) {
     

    return { ok: false, error: publicDict.order.genericError };
  }

  if (!(await hasFeature(store.organizationId, "online_store"))) {
    return { ok: false, error: publicDict.notAvailableDescription };
  }

  
  const services = await loadStoreServices(store.branchId);
  const servicesById = new Map(services.map((item) => [item.id, item]));

  console.log(services)
  // Merge duplicate ids and recompute every price from the database.
  const quantities = new Map<string, number>();
  for (const item of parsed.data.items) {
    if (!servicesById.has(item.serviceId)) {
      
      return { ok: false, error: publicDict.order.genericError };
    }
    quantities.set(
      item.serviceId,
      (quantities.get(item.serviceId) ?? 0) + item.quantity
    );
  }
  if (quantities.size === 0) {
    return { ok: false, error: publicDict.order.itemsRequired };
  }

  const isDelivery = parsed.data.fulfillment === "delivery";
  if (isDelivery) {
    if (!store.offersDelivery) {
      return { ok: false, error: publicDict.notAvailableDescription };
    }
    if (!parsed.data.deliveryAddress?.trim()) {
      return { ok: false, error: publicDict.order.addressRequired };
    }
  }

  // Coordinates are optional and only trusted as display hints. A pair is
  // stored only when both numbers are present.
  const coords = (lat: number | null | undefined, lng: number | null | undefined) =>
    lat != null && lng != null ? { lat, lng } : null;
  const pickupCoords = coords(parsed.data.pickupLat, parsed.data.pickupLng);
  const deliveryCoords = coords(parsed.data.deliveryLat, parsed.data.deliveryLng);

  const lines = [...quantities.entries()].map(([serviceId, quantity]) => {
    const service = servicesById.get(serviceId)!;
    return {
      service_id: service.id,
      service_name: service.name,
      unit_price: service.price,
      quantity,
      serial_number: null,
      basket_numbers: [] as string[],
    };
  });

  const subtotal = lines.reduce(
    (sum, line) => sum + line.unit_price * line.quantity,
    0
  );
  const deliveryFee = isDelivery ? store.deliveryFee : 0;
  const total = subtotal + deliveryFee;

  if (store.minOrder > 0 && total < store.minOrder) {
    return { ok: false, error: publicDict.order.minOrderError };
  }

  let pickupAt: string | null = null;
  if (parsed.data.pickupAt) {
    const timestamp = new Date(parsed.data.pickupAt);
    if (Number.isNaN(timestamp.getTime())) {
      return { ok: false, error: publicDict.order.genericError };
    }
    pickupAt = timestamp.toISOString();
  }

  const rawPhone = parsed.data.customerPhone.trim();
  const normalizedPhone = normalizeMoroccanPhone(rawPhone);
  if (!normalizedPhone) {
    return { ok: false, error: publicDict.order.phoneInvalid };
  }

  const service = createServiceClient();

  // One phone = one customer per branch; reuse the existing record.
  const { data: candidates } = await service
    .from("customers")
    .select("id, customer_number, phone")
    .eq("branch_id", store.branchId)
    .eq("is_deleted", false)
    .not("phone", "is", null);

  const existingCustomer = findCustomerMatchByPhone(
    candidates ?? [],
    normalizedPhone
  );

  let customerId = existingCustomer?.id ?? null;
  if (!customerId) {
    const { data: createdCustomer, error: customerError } = await service
      .from("customers")
      .insert({
        branch_id: store.branchId,
        name: parsed.data.customerName.trim(),
        phone: normalizedPhone,
      })
      .select("id")
      .single();

    if (customerError || !createdCustomer) {
      console.error("[store] customer create failed:", customerError);
      return { ok: false, error: publicDict.order.genericError };
    }
    customerId = createdCustomer.id;
  }


  const { data: orderNumber, error: numberError } = await service.rpc(
    "next_branch_order_number",
    { p_branch_id: store.branchId }
  );


  if (numberError || !orderNumber) {
    console.error("[store] order number failed:", numberError);
    return { ok: false, error: publicDict.order.genericError };
  }

  const { data: order, error: orderError } = await service
    .from("orders")
    .insert({
      branch_id: store.branchId,
      order_number: orderNumber,
      customer_id: customerId,
      employee_id: null,
      status: "pending",
      paid: false,
      payment_method: "cash",
      delivery: isDelivery,
      delivery_price: deliveryFee,
      delivery_address: isDelivery
        ? parsed.data.deliveryAddress?.trim() || null
        : null,
      pickup_address: isDelivery
        ? parsed.data.pickupAddress?.trim() || null
        : null,
      pickup_lat: isDelivery ? pickupCoords?.lat ?? null : null,
      pickup_lng: isDelivery ? pickupCoords?.lng ?? null : null,
      delivery_lat: isDelivery ? deliveryCoords?.lat ?? null : null,
      delivery_lng: isDelivery ? deliveryCoords?.lng ?? null : null,
      ...(pickupAt ? { pickup_at: pickupAt } : {}),
      subtotal,
      total_price: total,
      source: "online",
      customer_note: parsed.data.note?.trim() || null,
      organization_id: store.organizationId,
    })
    .select("id")
    .single();

    console.log("order : ", order)

  if (orderError || !order) {
    console.error("[store] order create failed:", orderError);
    return { ok: false, error: publicDict.order.genericError };
  }

  const { error: itemsError } = await service
    .from("order_items")
    .insert(lines.map((line) => ({ ...line, order_id: order.id })));


  if (itemsError) {
    console.error("[store] order items failed:", itemsError);
    // Do not leave a half-created order behind.
    await service.from("orders").delete().eq("id", order.id);
    return { ok: false, error: publicDict.order.genericError };
  }

  revalidatePath("/branch/orders");
  revalidatePath("/branch");
  revalidatePath("/admin");

  return { ok: true, orderNumber, normalizedPhone };
}

// ── Public: look up an order ─────────────────────────────────────────────────

export type TrackedOrder = {
  orderNumber: number;
  status: string;
  createdAt: string;
  pickupAt: string | null;
  delivery: boolean;
  deliveryAddress: string | null;
  total: number;
  items: { name: string; quantity: number; unitPrice: number }[];
};

export type TrackOrderResult =
  | { ok: true; order: TrackedOrder; storeName: string; storePhone: string | null }
  | { ok: false; error: string };

export async function lookupOnlineOrderAction(
  input: unknown
): Promise<TrackOrderResult> {
  const dict = await getDict();
  const parsed = trackOrderSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.store.public.track.notFound };
  }

  const service = createServiceClient();
  const store = await loadPublishedStore(parsed.data.slug);
  if (!store) {
    return { ok: false, error: dict.store.public.track.notFound };
  }

  const { data: orders } = await service
    .from("orders")
    .select(
      "id, order_number, status, created_at, pickup_at, delivery, delivery_address, total_price, customer_id"
    )
    .eq("organization_id", store.organizationId)
    .eq("order_number", parsed.data.orderNumber)
    .eq("source", "online")
    .eq("is_deleted", false);

  if (!orders?.length) {
    return { ok: false, error: dict.store.public.track.notFound };
  }

  const customerIds = [
    ...new Set(
      orders.map((order) => order.customer_id).filter((id): id is string => !!id)
    ),
  ];
  const { data: customers } = customerIds.length
    ? await service
        .from("customers")
        .select("id, phone")
        .in("id", customerIds)
    : { data: [] as { id: string; phone: string | null }[] };

  const wantedPhone = normalizeMoroccanPhone(parsed.data.phone) ?? null;
  const wantedDigits = parsed.data.phone.replace(/\D/g, "").replace(/^212/, "0");
  const order = orders.find((candidate) => {
    const customer = customers?.find(
      (row) => row.id === candidate.customer_id
    );
    if (!customer?.phone) return false;
    const stored = normalizeMoroccanPhone(customer.phone);
    if (wantedPhone && stored) return stored === wantedPhone;
    // Fallback for records saved before phones were normalized.
    const storedDigits = customer.phone.replace(/\D/g, "").replace(/^212/, "0");
    return storedDigits.length > 0 && storedDigits === wantedDigits;
  });

  if (!order) {
    return { ok: false, error: dict.store.public.track.notFound };
  }

  const { data: items } = await service
    .from("order_items")
    .select("service_name, unit_price, quantity")
    .eq("order_id", order.id)
    .order("created_at");

  return {
    ok: true,
    storeName: store.name,
    storePhone: store.phone,
    order: {
      orderNumber: order.order_number,
      status: order.status,
      createdAt: order.created_at,
      pickupAt: order.pickup_at,
      delivery: order.delivery,
      deliveryAddress: order.delivery_address,
      total: Number(order.total_price) || 0,
      items: (items ?? []).map((item) => ({
        name: item.service_name,
        quantity: item.quantity,
        unitPrice: Number(item.unit_price) || 0,
      })),
    },
  };
}
