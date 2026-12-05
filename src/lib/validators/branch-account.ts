import { z } from "zod";

import type { Dict } from "@/lib/i18n/dictionaries";

/** Server-side: the branch account password supplied by the Super Admin. */
export function branchUserPasswordSchema(dict: Dict) {
  return z.object({
    branch_id: z.string().uuid(),
    password: z
      .string()
      .min(1, dict.validation.passwordRequired)
      .min(15, dict.validation.passwordMin)
      .max(72),
  });
}
export type BranchUserPasswordValues = z.infer<
  ReturnType<typeof branchUserPasswordSchema>
>;

/** Create / reset form: password + confirmation (client only). */
export function branchUserPasswordFormSchema(dict: Dict) {
  return z
    .object({
      password: z
        .string()
        .min(1, dict.validation.passwordRequired)
        .min(15, dict.validation.passwordMin)
        .max(72),
      confirmPassword: z.string().min(1, dict.validation.confirmRequired),
    })
    .refine((value) => value.password === value.confirmPassword, {
      message: dict.validation.passwordsMismatch,
      path: ["confirmPassword"],
    });
}
export type BranchUserPasswordFormValues = z.infer<
  ReturnType<typeof branchUserPasswordFormSchema>
>;

/** 5-digit employee matricule for branch check-in / check-out. */
export function matriculeSchema(dict: Dict) {
  return z
    .string()
    .trim()
    .regex(/^\d{5}$/, dict.branchHome.matriculeInvalid);
}
export type MatriculeValues = z.infer<ReturnType<typeof matriculeSchema>>;

/** Parse a raw matricule input; returns the normalized value or null. */
export function parseMatricule(dict: Dict, value: string): string | null {
  const parsed = matriculeSchema(dict).safeParse(value);
  return parsed.success ? parsed.data : null;
}