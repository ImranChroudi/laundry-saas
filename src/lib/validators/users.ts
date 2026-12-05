import { z } from "zod";

import type { Dict } from "@/lib/i18n/dictionaries";
import type { Database } from "@/types/database";

export type ManagedRole = Extract<
  Database["public"]["Enums"]["user_role"],
  "admin" | "accountant"
>;

/** Roles manageable through the User Management screen (super_admin excluded). */
export const MANAGED_ROLES = ["admin", "accountant"] as const satisfies readonly ManagedRole[];

export function isManagedRole(value: unknown): value is ManagedRole {
  return value === "admin" || value === "accountant";
}

export function usersListSchema() {
  return z.object({
    search: z.string().optional(),
    role: z.enum(["all", "admin", "accountant"]).default("all"),
    status: z.enum(["all", "active", "inactive"]).default("all"),
  });
}
export type UsersListValues = z.infer<ReturnType<typeof usersListSchema>>;

const branchIds = (dict: Dict) =>
  z
    .array(z.string().uuid())
    .min(1, dict.userManagement.atLeastOneBranch)
    .max(500);

export function createUserSchema(dict: Dict) {
  return z.object({
    fullName: z
      .string()
      .trim()
      .min(2, dict.userManagement.nameMinError)
      .max(80, dict.userManagement.nameMaxError),
    email: z
      .string()
      .trim()
      .min(1, dict.validation.emailRequired)
      .email(dict.validation.emailInvalid)
      .toLowerCase(),
    password: z.string().min(15, dict.userManagement.passwordMin),
    role: z.enum(MANAGED_ROLES),
    branchIds: branchIds(dict),
  });
}
export type CreateUserValues = z.infer<ReturnType<typeof createUserSchema>>;
export type CreateUserInput = {
  fullName: string;
  email: string;
  password: string;
  role: ManagedRole;
  branchIds: string[];
};

export function updateUserSchema(dict: Dict) {
  return z.object({
    id: z.string().uuid(),
    fullName: z
      .string()
      .trim()
      .min(2, dict.userManagement.nameMinError)
      .max(80, dict.userManagement.nameMaxError),
    role: z.enum(MANAGED_ROLES),
    branchIds: branchIds(dict),
    isActive: z.boolean(),
  });
}
export type UpdateUserValues = z.infer<ReturnType<typeof updateUserSchema>>;
export type UpdateUserInput = {
  id: string;
  fullName: string;
  role: ManagedRole;
  branchIds: string[];
  isActive: boolean;
};

export function setUserActiveSchema() {
  return z.object({
    id: z.string().uuid(),
    active: z.boolean(),
  });
}
export type SetUserActiveValues = z.infer<ReturnType<typeof setUserActiveSchema>>;

export const userIdSchema = z.object({
  id: z.string().uuid(),
});