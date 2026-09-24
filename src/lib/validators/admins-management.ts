import { z } from "zod";

import type { Dict } from "@/lib/i18n/dictionaries";
import { ALL_ADMIN_PERMISSIONS } from "@/lib/auth/roles";

/** uid() id for any user we control profiles for. */
export function adminUserIdSchema(input: unknown) {
  return z.object({ id: z.string().uuid() });
}

/** Public + internal fields for the /admin/admins board & manage dialogs. */
export function adminsListSchema() {
  return z.object({
    search: z.string().trim().max(60).optional(),
    role: z
      .enum(["all", "super_admin", "admin", "branch_employee"])
      .optional()
      .default("all"),
    status: z
      .enum(["all", "active", "inactive", "deleted"])
      .optional()
      .default("all"),
  });
}

/** Create an admin profile: role admin|super_admin, name, phone, permissions. */
export function createAdminSchema(dict: Dict) {
  return z.object({
    role: z.enum(["admin", "super_admin"] as const),
    full_name: z
      .string()
      .trim()
      .min(2, dict.adminManagement.nameMinError)
      .max(80, dict.adminManagement.nameMaxError),
    phone: z
      .string()
      .trim()
      .max(30, dict.adminManagement.phoneMaxError)
      .optional()
      .or(z.literal("")),
    permissions: z
      .array(z.enum(ALL_ADMIN_PERMISSIONS as never))
      .default([]),
    branch_ids: z.array(z.string().uuid()).default([]),
  });
}

export type CreateAdminValues = z.infer<ReturnType<typeof createAdminSchema>>;

/** Update existing admin profile: activation + role + name + active state. */
export function updateAdminSchema(dict: Dict) {
  return createAdminSchema(dict).extend({
    id: z.string().uuid(),
    is_active: z.boolean(),
  });
}

export type UpdateAdminValues = z.infer<ReturnType<typeof updateAdminSchema>>;

/** Toggle is_active on a profile (activate / deactivate). */
export function setAdminActiveSchema() {
  return z.object({ id: z.string().uuid(), is_active: z.boolean() });
}

/** Permissions-only update: the flat admin_permissions JSONB mix. */
export function setAdminPermissionsSchema() {
  return z.object({
    id: z.string().uuid(),
    permissions: z.array(z.enum(ALL_ADMIN_PERMISSIONS as never)).default([]),
  });
}

/** Branch-scope update via the branch_user_access M2M. */
export function setAdminBranchesSchema() {
  return z.object({
    id: z.string().uuid(),
    branch_ids: z.array(z.string().uuid()).default([]),
  });
}

export type AdminManagementSchema = CreateAdminValues;
