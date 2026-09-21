import { z } from "zod";

import type { Dict } from "@/lib/i18n/dictionaries";

export function createLoginSchema(dict: Dict) {
  return z.object({
    email: z
      .string()
      .trim()
      .min(1, dict.validation.emailRequired)
      .email(dict.validation.emailInvalid),
    password: z
      .string()
      .min(1, dict.validation.passwordRequired)
      .min(8, dict.validation.passwordMin)
      .max(72),
  });
}
export type LoginValues = z.infer<ReturnType<typeof createLoginSchema>>;

export function createCodeSchema(dict: Dict) {
  return z.object({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, dict.validation.codeFormat),
  });
}
export type CodeValues = z.infer<ReturnType<typeof createCodeSchema>>;

export function createForgotSchema(dict: Dict) {
  return z.object({
    email: z
      .string()
      .trim()
      .min(1, dict.validation.emailRequired)
      .email(dict.validation.emailInvalid),
  });
}
export type ForgotValues = z.infer<ReturnType<typeof createForgotSchema>>;

export function createResetSchema(dict: Dict) {
  return z
    .object({
      password: z
        .string()
        .min(1, dict.validation.passwordRequired)
        .min(8, dict.validation.passwordMin)
        .max(72),
      confirmPassword: z.string().min(1, dict.validation.confirmRequired),
    })
    .refine((value) => value.password === value.confirmPassword, {
      message: dict.validation.passwordsMismatch,
      path: ["confirmPassword"],
    });
}
export type ResetValues = z.infer<ReturnType<typeof createResetSchema>>;