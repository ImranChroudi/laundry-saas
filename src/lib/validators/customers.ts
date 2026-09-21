import { z } from "zod";

import type { Dict } from "@/lib/i18n/dictionaries";

export const uuid = z.string().uuid();

// ── Create / update ──────────────────────────────────────────────────────────

/**
 * Shared create/edit schema. `phone` is optional and mirrors the branches
 * validator: an empty string is normalised to null, never stored as "".
 * `branch_id` is the branch the customer belongs to (server actions always
 * overwrite it with the session branch id — clients never choose it).
 */
export function customerSchema(dict: Dict) {
  return z.object({
    branch_id: uuid.optional(),
    name: z
      .string()
      .trim()
      .min(1, dict.customers.nameMin)
      .max(120, dict.customers.nameMax),
    phone: z
      .string()
      .trim()
      .max(30, dict.customers.phoneMax)
      .optional()
      .or(z.literal("")),
  });
}
export type CustomerValues = z.infer<ReturnType<typeof customerSchema>>;

export function customerIdSchema() {
  return z.object({
    id: uuid,
    branch_id: uuid.optional(),
  });
}
export type CustomerIdValues = z.infer<ReturnType<typeof customerIdSchema>>;
