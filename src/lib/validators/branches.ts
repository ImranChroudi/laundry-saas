import { z } from "zod";

import type { Dict } from "@/lib/i18n/dictionaries";

const phone = (dict: Dict) =>
  z
    .string()
    .trim()
    .max(30, dict.branches.phoneMax)
    .optional()
    .or(z.literal(""));

const branchFields = (dict: Dict) =>
  z.object({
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

/** Clerk's password policy used for branch logins. */
export function branchPasswordSchema(dict: Dict) {
  return z
    .string()
    .min(1, dict.validation.passwordRequired)
    .min(15, dict.validation.passwordMin)
    .max(72, dict.validation.passwordMax);
}

export function createBranchSchema(dict: Dict) {
  return branchFields(dict).extend({
    // The branch login is created in the same step as the branch.
    password: branchPasswordSchema(dict),
  });
}
export type CreateBranchValues = z.infer<ReturnType<typeof createBranchSchema>>;
export type CreateBranchInput = {
  name: string;
  email: string;
  phone: string | null;
  password: string;
};

export function updateBranchSchema(dict: Dict) {
  return branchFields(dict).extend({
    id: z.string().uuid(),
    is_active: z.boolean(),
  });
}
export type UpdateBranchValues = z.infer<ReturnType<typeof updateBranchSchema>>;

/** Shared create/edit form values: id absent = create; is_active shown when editing. */
export function branchFormSchema(dict: Dict) {
  return z
    .object({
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
      password: z.string().max(72),
      is_active: z.boolean(),
    })
    .superRefine((value, ctx) => {
      // Editing an existing branch does not touch its login here; a new branch
      // must set the password used to create its Clerk account.
      if (value.id) return;
      if (!value.password) {
        ctx.addIssue({
          code: "custom",
          message: dict.validation.passwordRequired,
          path: ["password"],
        });
      } else if (value.password.length < 15) {
        ctx.addIssue({
          code: "custom",
          message: dict.validation.passwordMin,
          path: ["password"],
        });
      }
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
