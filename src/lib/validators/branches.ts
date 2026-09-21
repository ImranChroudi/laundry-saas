import { z } from "zod";

import type { Dict } from "@/lib/i18n/dictionaries";

const phone = (dict: Dict) =>
  z
    .string()
    .trim()
    .max(30, dict.branches.phoneMax)
    .optional()
    .or(z.literal(""));

export function createBranchSchema(dict: Dict) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(2, dict.branches.nameMin)
      .max(120, dict.branches.nameMax),
    email: z
      .string()
      .trim()
      .min(1, dict.validation.emailRequired)
      .email(dict.validation.emailInvalid),
    phone: phone(dict),
  });
}
export type CreateBranchValues = z.infer<ReturnType<typeof createBranchSchema>>;
export type CreateBranchInput = { name: string; email: string; phone: string | null };

export function updateBranchSchema(dict: Dict) {
  return createBranchSchema(dict).extend({
    id: z.string().uuid(),
    is_active: z.boolean(),
  });
}
export type UpdateBranchValues = z.infer<ReturnType<typeof updateBranchSchema>>;

/** Shared create/edit form values: id absent = create; is_active shown when editing. */
export function branchFormSchema(dict: Dict) {
  return z.object({
    id: z.string().uuid().optional(),
    name: z
      .string()
      .trim()
      .min(2, dict.branches.nameMin)
      .max(120, dict.branches.nameMax),
    email: z
      .string()
      .trim()
      .min(1, dict.validation.emailRequired)
      .email(dict.validation.emailInvalid),
    phone: z.string().trim().max(30, dict.branches.phoneMax),
    is_active: z.boolean(),
  });
}
export type BranchFormValues = z.infer<ReturnType<typeof branchFormSchema>>;

export const branchIdSchema = z.object({
  id: z.string().uuid(),
});

export function setBranchActiveSchema() {
  return branchIdSchema.extend({
    active: z.boolean(),
  });
}
export type SetBranchActiveValues = z.infer<ReturnType<typeof setBranchActiveSchema>>;