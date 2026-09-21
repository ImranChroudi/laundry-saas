"use server";

import { revalidatePath } from "next/cache";

import { requireBranch } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import {
  customerIdSchema,
  customerSchema,
} from "@/lib/validators/customers";

export type CustomerActionResult =
  | { ok: true }
  | { ok: false; error: string };

async function getBranchScope(): Promise<
  { ok: true; branchId: string } | { ok: false; error: string }
> {
  const dict = await getDict();
  const session = await requireBranch();
  if (!session.branch) {
    return { ok: false, error: dict.customers.unauthorized };
  }
  return { ok: true, branchId: session.branch.id };
}

// ── Create ────────────────────────────────────────────────────────────────────

export async function createCustomerAction(
  input: unknown
): Promise<CustomerActionResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const parsed = customerSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("customers").insert({
    branch_id: scope.branchId,
    name: parsed.data.name,
    phone: parsed.data.phone?.trim() ? parsed.data.phone.trim() : null,
  });

  if (error) return { ok: false, error: dict.customers.genericError };

  revalidatePath("/branch/customers");
  return { ok: true };
}

// ── Edit ──────────────────────────────────────────────────────────────────────

export async function updateCustomerAction(
  input: unknown
): Promise<CustomerActionResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const parsed = customerSchema(dict)
    .extend({ id: customerIdSchema().shape.id })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("customers")
    .update({
      name: parsed.data.name,
      phone: parsed.data.phone?.trim() ? parsed.data.phone.trim() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId);

  if (error) return { ok: false, error: dict.customers.genericError };

  revalidatePath("/branch/customers");
  return { ok: true };
}

// ── Soft delete ───────────────────────────────────────────────────────────────

export async function softDeleteCustomerAction(
  input: unknown
): Promise<CustomerActionResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const parsed = customerIdSchema().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.customers.genericError };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("customers")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId);

  if (error) return { ok: false, error: dict.customers.genericError };

  revalidatePath("/branch/customers");
  return { ok: true };
}
