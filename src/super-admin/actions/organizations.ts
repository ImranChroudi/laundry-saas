"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireSuperAdmin } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createServiceClient } from "@/lib/supabase/service";

export type OrganizationActionResult =
  | { ok: true }
  | { ok: false; error: string };

const setActiveSchema = z.object({
  id: z.string().uuid(),
  active: z.boolean(),
});

/**
 * Activate / deactivate a tenant.
 *
 * `paused` is the schema's deactivated state; users of a paused organization
 * are rejected by the auth guard (super admins are exempt so they can always
 * restore it).
 */
export async function setOrganizationActiveAction(
  input: unknown
): Promise<OrganizationActionResult> {
  const dict = await getDict();
  const session = await requireSuperAdmin();

  const parsed = setActiveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.organizations.genericError };
  }

  if (
    !parsed.data.active &&
    parsed.data.id === session.profile.organization_id
  ) {
    return { ok: false, error: dict.organizations.cannotDeactivateCurrent };
  }

  const service = createServiceClient();

  const { data: organization, error: lookupError } = await service
    .from("organizations")
    .select("id")
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (lookupError || !organization) {
    return { ok: false, error: dict.organizations.genericError };
  }

  const { error: updateError } = await service
    .from("organizations")
    .update({ subscription_status: parsed.data.active ? "active" : "paused" })
    .eq("id", parsed.data.id);

  if (updateError) {
    return { ok: false, error: dict.organizations.genericError };
  }

  revalidatePath("/super-admin");
  revalidatePath("/super-admin/organizations");
  return { ok: true };
}
