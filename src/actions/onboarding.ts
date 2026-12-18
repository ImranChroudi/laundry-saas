"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

import { trialDates } from "@/lib/billing/state";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createServiceClient } from "@/lib/supabase/service";
import { createOrganizationSchema } from "@/lib/validators/onboarding";

export type CreateOrganizationResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string };

/**
 * Self-service tenant creation for a freshly signed-up Clerk user.
 *
 * The caller has no `profiles` row yet, so RLS cannot authorize the insert:
 * the service client is used deliberately. Safety rules:
 *  - the Clerk session must exist and expose an e-mail address;
 *  - the user must not already have a profile (no second organization);
 *  - the organization is created first, then its first `admin` profile;
 *    if the profile insert fails the organization is deleted again.
 *
 * A self-created organization is always `trialing` and its creator becomes an
 * `admin` of that organization — never a `super_admin`.
 */
export async function createOrganizationAction(
  input: unknown
): Promise<CreateOrganizationResult> {
  const dict = await getDict();

  const { userId } = await auth();
  if (!userId) {
    return { ok: false, error: dict.onboarding.sessionExpired };
  }

  const user = await currentUser();
  const email =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses?.[0]?.emailAddress ??
    null;
  if (!email) {
    return { ok: false, error: dict.onboarding.sessionExpired };
  }

  const parsed = createOrganizationSchema(dict).safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? dict.onboarding.genericError,
    };
  }

  const service = createServiceClient();

  // One organization per identity: a profile already means the account is
  // onboarded (or was provisioned by an administrator).
  const { data: existing, error: existingError } = await service
    .from("profiles")
    .select("id")
    .eq("clerk_id", userId)
    .maybeSingle();

  if (existingError) {
    console.error("[onboarding] profile lookup failed:", existingError);
    return { ok: false, error: dict.onboarding.genericError };
  }
  if (existing) {
    return { ok: false, error: dict.onboarding.alreadyMember };
  }

  // The plan chosen on the sign-up form, validated against the catalogue.
  // Falls back to `starter` when the plan tables are unavailable.
  let planId = parsed.data.planId ?? "starter";
  const { data: planRow, error: planLookupError } = await service
    .from("plans")
    .select("id, is_active")
    .eq("id", planId)
    .maybeSingle();
  if (!planLookupError && (!planRow || !planRow.is_active)) {
    planId = "starter";
  }

  const { trialEndsAt, graceEndsAt } = trialDates(new Date());

  let { data: organization, error: organizationError } = await service
    .from("organizations")
    .insert({
      name: parsed.data.organizationName,
      slug: parsed.data.slug,
      subscription_status: "trialing",
      plan_id: planId,
      trial_ends_at: trialEndsAt.toISOString(),
      grace_ends_at: graceEndsAt.toISOString(),
    })
    .select("id")
    .single();

  // Before migration 0033 the plan column does not exist; keep self-service
  // onboarding working by retrying without it.
  if (
    organizationError &&
    (organizationError.code === "42703" ||
      organizationError.code === "PGRST204")
  ) {
    ({ data: organization, error: organizationError } = await service
      .from("organizations")
      .insert({
        name: parsed.data.organizationName,
        slug: parsed.data.slug,
        subscription_status: "trialing",
      })
      .select("id")
      .single());
  }

  if (organizationError || !organization) {
    if (organizationError?.code === "23505") {
      return { ok: false, error: dict.onboarding.slugTaken };
    }
    console.error("[onboarding] organization insert failed:", organizationError);
    return { ok: false, error: dict.onboarding.genericError };
  }

  const { error: profileError } = await service.from("profiles").insert({
    organization_id: organization.id,
    clerk_id: userId,
    email,
    full_name: parsed.data.fullName,
    role: "admin",
    is_active: true,
    last_login_at: new Date().toISOString(),
  });

  if (profileError) {
    // Roll the organization back so a failed onboarding leaves no orphan.
    await service.from("organizations").delete().eq("id", organization.id);

    if (profileError.code === "23505") {
      // Unique `profiles.clerk_id` (or the per-organization e-mail index).
      return { ok: false, error: dict.onboarding.alreadyMember };
    }
    console.error("[onboarding] profile insert failed:", profileError);
    return { ok: false, error: dict.onboarding.genericError };
  }

  revalidatePath("/admin");
  revalidatePath("/super-admin");
  // A brand-new organization has no branch yet; every operational page needs
  // one, so onboarding continues directly on the first-branch form.
  return { ok: true, redirectTo: "/admin/branches?new=1" };
}
