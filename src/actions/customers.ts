"use server";

import { revalidatePath } from "next/cache";

import { requireBranch } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import {
  findCustomerMatchByPhone,
  normalizeMoroccanPhone,
} from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import {
  customerIdSchema,
  customerSchema,
} from "@/lib/validators/customers";

export type CustomerActionResult =
  | { ok: true }
  | { ok: false; error: string };

export type BranchCustomer = {
  id: string;
  customer_number: number;
  name: string;
  phone: string | null;
};

export type CustomerSaveResult =
  | { ok: true; customer: BranchCustomer; duplicate: boolean }
  | { ok: false; error: string };

export type CustomerLookupResult =
  | { ok: true; customer: BranchCustomer | null }
  | { ok: false; error: string };

/**
 * Look up a customer of THIS branch by its customer number or by phone.
 * Employee-facing helper for the order form's returning-customer flow.
 */
export async function lookupCustomerAction(input: {
  customer_number?: number | null;
  phone?: string | null;
}): Promise<CustomerLookupResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const supabase = await createClient();

  if (input.customer_number) {
    const number = Number(input.customer_number);
    if (!Number.isInteger(number) || number < 1) {
      return { ok: true, customer: null };
    }
    const { data, error } = await supabase
      .from("customers")
      .select("id, customer_number, name, phone")
      .eq("branch_id", scope.branchId)
      .eq("customer_number", number)
      .eq("is_deleted", false)
      .maybeSingle();
    if (error) return { ok: false, error: dict.customers.genericError };
    return { ok: true, customer: data ?? null };
  }

  const phone = input.phone?.trim();
  if (!phone) return { ok: true, customer: null };

  const { data: candidates, error } = await supabase
    .from("customers")
    .select("id, customer_number, name, phone")
    .eq("branch_id", scope.branchId)
    .eq("is_deleted", false)
    .not("phone", "is", null);
  if (error) return { ok: false, error: dict.customers.genericError };

  return { ok: true, customer: findCustomerMatchByPhone(candidates ?? [], phone) };
}

/**
 * Shared phone normalization for stored customers: keep the canonical +212
 * form when valid, otherwise keep the trimmed raw input (never nullifies a
 * phone completely without the caller agreeing).
 */
function normalizePhoneForStore(rawPhone: string | null | undefined): string | null {
  const trimmed = rawPhone?.trim();
  if (!trimmed) return null;
  return normalizeMoroccanPhone(trimmed) ?? trimmed;
}

/** All non-deleted customers of a branch that have a phone. */
async function branchCustomersWithPhone(branchId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("id, customer_number, name, phone")
    .eq("branch_id", branchId)
    .eq("is_deleted", false)
    .not("phone", "is", null);
  return { candidates: data ?? [], error };
}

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
): Promise<CustomerSaveResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const parsed = customerSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const name = parsed.data.name;
  const phone = normalizePhoneForStore(parsed.data.phone);

  const supabase = await createClient();

  // Prevent duplicate customers: same phone (within this branch) => return the
  // existing customer instead of creating a second row.
  if (phone) {
    const { candidates } = await branchCustomersWithPhone(scope.branchId);
    const existing = findCustomerMatchByPhone(candidates, phone);
    if (existing) {
      return { ok: true, customer: existing, duplicate: true };
    }
  }

  const { data: created, error } = await supabase
    .from("customers")
    .insert({ branch_id: scope.branchId, name, phone })
    .select("id, customer_number, name, phone")
    .single();

  if (error || !created) {
    console.error("Customer create error:", error);
    return { ok: false, error: dict.customers.genericError };
  }

  revalidatePath("/branch/customers");
  return { ok: true, customer: created, duplicate: false };
}

// ── Edit ──────────────────────────────────────────────────────────────────────

export async function updateCustomerAction(
  input: unknown
): Promise<CustomerSaveResult> {
  const dict = await getDict();
  const scope = await getBranchScope();
  if (!scope.ok) return scope;

  const parsed = customerSchema(dict)
    .extend({ id: customerIdSchema().shape.id })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  const phone = normalizePhoneForStore(parsed.data.phone);
  const supabase = await createClient();

  const { data: current } = await supabase
    .from("customers")
    .select("id")
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId)
    .maybeSingle();
  if (!current) {
    return { ok: false, error: dict.customers.notFound };
  }

  // Same phone as another customer of this branch => do not allow the edit;
  // return the existing customer so the employee knows who owns that number.
  if (phone) {
    const { candidates } = await branchCustomersWithPhone(scope.branchId);
    const existing = findCustomerMatchByPhone(candidates, phone);
    if (existing && existing.id !== parsed.data.id) {
      return { ok: true, customer: existing, duplicate: true };
    }
  }

  const { error } = await supabase
    .from("customers")
    .update({
      name: parsed.data.name,
      phone,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id)
    .eq("branch_id", scope.branchId);

  if (error) return { ok: false, error: dict.customers.genericError };

  const { data: updated } = await supabase
    .from("customers")
    .select("id, customer_number, name, phone")
    .eq("id", parsed.data.id)
    .single();

  revalidatePath("/branch/customers");
  return {
    ok: true,
    customer: updated ?? { id: parsed.data.id, customer_number: 0, name: parsed.data.name, phone },
    duplicate: false,
  };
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
