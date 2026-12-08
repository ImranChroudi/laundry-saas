import { z } from "zod";

import type { Dict } from "@/lib/i18n/dictionaries";

const optionalUrl = (message: string) =>
  z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .refine(
      (value) => !value || /^(https?:\/\/|\/)/i.test(value),
      message
    );

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().nullable();

/** Browser Geolocation coordinates are optional and only sent when captured. */
const latitude = z.number().min(-90).max(90).optional().nullable();
const longitude = z.number().min(-180).max(180).optional().nullable();

/** Admin store settings form. */
export function storeSettingsSchema(dict: Dict) {
  return z.object({
    isPublished: z.boolean(),
    displayName: optionalText(120),
    tagline: optionalText(160),
    description: optionalText(2000),
    logoUrl: optionalUrl(dict.store.admin.genericError),
    coverUrl: optionalUrl(dict.store.admin.genericError),
    phone: optionalText(30),
    whatsapp: optionalText(30),
    address: optionalText(300),
    city: optionalText(80),
    openingHours: optionalText(200),
    defaultBranchId: z.string().uuid().optional().nullable(),
    offersDelivery: z.boolean(),
    deliveryFee: z
      .number({ error: dict.store.admin.genericError })
      .min(0, dict.store.admin.genericError)
      .max(100_000, dict.store.admin.genericError),
    minOrder: z
      .number({ error: dict.store.admin.genericError })
      .min(0, dict.store.admin.genericError)
      .max(1_000_000, dict.store.admin.genericError),
  });
}

export type StoreSettingsValues = z.infer<
  ReturnType<typeof storeSettingsSchema>
>;

/** Public order request submitted by a customer. */
export function onlineOrderSchema(dict: Dict) {
  const o = dict.store.public.order;
  return z.object({
    slug: z.string().trim().min(1).max(80),
    customerName: z.string().trim().min(2, o.nameRequired).max(120),
    customerPhone: z
      .string()
      .trim()
      .min(6, o.phoneInvalid)
      .max(30)
      .refine(
        (value) => /^\d{10,}$/.test(value.replace(/\D/g, "")),
        o.phoneInvalid
      ),
    fulfillment: z.enum(["pickup", "delivery"]),
    pickupAddress: optionalText(500),
    deliveryAddress: optionalText(500),
    pickupLat: latitude,
    pickupLng: longitude,
    deliveryLat: latitude,
    deliveryLng: longitude,
    pickupAt: optionalText(40),
    note: optionalText(1000),
    items: z
      .array(
        z.object({
          serviceId: z.string().uuid(),
          quantity: z.number().int().min(1).max(10_000),
        })
      )
      .min(1, o.itemsRequired),
  });
}

export type OnlineOrderValues = z.infer<ReturnType<typeof onlineOrderSchema>>;

/** Public order tracking lookup. */
export function trackOrderSchema(dict: Dict) {
  return z.object({
    slug: z.string().trim().min(1).max(80),
    orderNumber: z
      .number({ error: dict.store.public.track.notFound })
      .int()
      .positive(),
    phone: z.string().trim().min(6, dict.store.public.track.notFound),
  });
}
