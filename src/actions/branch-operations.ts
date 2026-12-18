"use server";

import { revalidatePath } from "next/cache";

import { getSessionProfile } from "@/lib/auth/guard";
import { canOperate } from "@/lib/auth/roles";
import { adjustBranchCash } from "@/lib/cash";
import type { Dict } from "@/lib/i18n/dictionaries";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getSupabase } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  adjustCashSchema,
  catalogVisibilitySchema,
  employeeIdSchema,
  employeeSchema,
  productIdSchema,
  productSchema,
  expenseIdSchema,
  expenseSchema,
  renameServiceCategorySchema,
  reorderServiceCategoriesSchema,
  serviceCategoryIdSchema,
  serviceCategorySchema,
  serviceIdSchema,
  serviceSchema,
  serviceUpdateSchema,
  setEmployeeActiveSchema,
} from "@/lib/validators/branch-operations";

type BranchActionResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Re-auth + role check for every mutation, mirroring `actions/branches.ts`.
 * RLS also protects the rows, but actions never trust the UI.
 */
async function checkAdmin(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const dict = await getDict();
  const session = await getSessionProfile();
  if (!session || !canOperate(session.profile.role)) {
    return { ok: false, error: dict.branchDetail.notAuthorized };
  }
  return { ok: true };
}

/** Branch detail page + the admin-wide catalog pages. */
function refreshBranch(branchId: string) {
  revalidatePath(`/admin/branches/${branchId}`);
  revalidatePath("/admin/services");
  revalidatePath("/admin/employees");
  revalidatePath("/admin/expenses");
  revalidatePath("/admin/products");
}

// ── Expenses ────────────────────────────────────────────────────────────────

export async function upsertExpenseAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = expenseSchema(dict).safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const deductFromCash =
    (input as { deduct_from_cash?: boolean })?.deduct_from_cash === true;

  const supabase = await getSupabase();

  // Optionally deduct the expense from the branch cash balance first, so a
  // failed cash adjustment doesn't leave a dangling expense row.
  let deducted = false;
  const service = createServiceClient();
  if (deductFromCash) {
    const cash = await adjustBranchCash(
      service,
      parsed.data.branch_id,
      -Math.abs(parsed.data.amount)
    );
    if (!cash.ok) {
      return { ok: false, error: dict.branchDetail.genericError };
    }
    deducted = true;
  }

  const { error } = await supabase.from("expenses").insert({
    branch_id: parsed.data.branch_id,
    amount: parsed.data.amount,
    description: parsed.data.description,
  });

  if (error) {
    // Roll back the cash deduction if the expense insert failed.
    if (deducted) {
      await adjustBranchCash(
        service,
        parsed.data.branch_id,
        Math.abs(parsed.data.amount)
      );
    }
    return { ok: false, error: dict.branchDetail.genericError };
  }

  if (deducted) {
    const session = await getSessionProfile();
    await service.from("branch_cash_log").insert({
      branch_id: parsed.data.branch_id,
      amount: -Math.abs(parsed.data.amount),
      note: parsed.data.description,
      created_by: session?.profile.id ?? null,
    });
  }

  refreshBranch(parsed.data.branch_id);
  if (deducted) {
    revalidatePath("/admin/branches");
  }
  return { ok: true };
}

export async function deleteExpenseAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = expenseIdSchema().safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const { error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", parsed.data.id)
    .eq("branch_id", parsed.data.branch_id);

  if (error) return { ok: false, error: dict.branchDetail.genericError };

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

// ── Products ─────────────────────────────────────────────────────────
export async function upsertProductAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = productSchema(dict).safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const { error } = await supabase.from("products").insert({
    branch_id: parsed.data.branch_id,
    name: parsed.data.name,
    price: parsed.data.price,
    quantity: parsed.data.quantity,
    photo_url: parsed.data.photo_url || null,
    show_in_store: parsed.data.show_in_store,
  });

  if (error) {
    console.error("[products] insert failed", error);
    return { ok: false, error: dict.branchDetail.genericError };
  }

  refreshBranch(parsed.data.branch_id);
  revalidatePath("/admin/branches");
  return { ok: true };
}

export async function updateProductAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = productSchema(dict)
    .extend({ id: productIdSchema().shape.id })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const { error } = await supabase
    .from("products")
    .update({
      name: parsed.data.name,
      price: parsed.data.price,
      quantity: parsed.data.quantity,
      photo_url: parsed.data.photo_url || null,
      show_in_store: parsed.data.show_in_store,
    })
    .eq("id", parsed.data.id)
    .eq("branch_id", parsed.data.branch_id);

  if (error) return { ok: false, error: dict.branchDetail.genericError };

  refreshBranch(parsed.data.branch_id);
  revalidatePath("/admin/branches");
  return { ok: true };
}

export async function softDeleteProductAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = productIdSchema().safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const { error } = await supabase
    .from("products")
    .update({ is_deleted: true })
    .eq("id", parsed.data.id)
    .eq("branch_id", parsed.data.branch_id);

  if (error) return { ok: false, error: dict.branchDetail.genericError };

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

export async function restoreProductAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = productIdSchema().safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const { error } = await supabase
    .from("products")
    .update({ is_deleted: false })
    .eq("id", parsed.data.id)
    .eq("branch_id", parsed.data.branch_id);

  if (error) return { ok: false, error: dict.branchDetail.genericError };

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

// ── Employees ────────────────────────────────────────────────────────────────

const MATRICULE_MIN = 10000;
const MATRICULE_MAX = 99999;

function randomMatricule(): string {
  return String(
    MATRICULE_MIN +
      Math.floor(Math.random() * (MATRICULE_MAX - MATRICULE_MIN + 1))
  );
}

export async function upsertEmployeeAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = employeeSchema(dict).safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const { error } = await supabase.from("employees").insert({
    branch_id: parsed.data.branch_id,
    name: parsed.data.name,
    salary: parsed.data.salary,
    is_active: parsed.data.is_active,
    matricule: randomMatricule(),
  });

  if (error) {
    // Collision on the globally-unique 5-digit matricule -> retry with a new one.
    if (error.code === "23505" && /employees_matricule_key/.test(error.message)) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const { error: retryError } = await supabase.from("employees").insert({
          branch_id: parsed.data.branch_id,
          name: parsed.data.name,
          salary: parsed.data.salary,
          is_active: parsed.data.is_active,
          matricule: randomMatricule(),
        });
        if (!retryError) {
          refreshBranch(parsed.data.branch_id);
          return { ok: true };
        }
        if (retryError.code !== "23505") break;
      }
      return { ok: false, error: dict.branchDetail.genericError };
    }
    return { ok: false, error: dict.branchDetail.genericError };
  }

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

export async function updateEmployeeAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = employeeSchema(dict)
    .extend({ id: employeeIdSchema().shape.id })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const { error } = await supabase
    .from("employees")
    .update({
      name: parsed.data.name,
      salary: parsed.data.salary,
      is_active: parsed.data.is_active,
    })
    .eq("id", parsed.data.id)
    .eq("branch_id", parsed.data.branch_id);

  if (error) return { ok: false, error: dict.branchDetail.genericError };

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

export async function setEmployeeActiveAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = setEmployeeActiveSchema().safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const { error } = await supabase
    .from("employees")
    .update({ is_active: parsed.data.active })
    .eq("id", parsed.data.id)
    .eq("branch_id", parsed.data.branch_id);

  if (error) return { ok: false, error: dict.branchDetail.genericError };

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

// ── Services ─────────────────────────────────────────────────────────────────

/**
 * Resolve the category selected in the service form:
 *   "none" / missing -> uncategorised
 *   "new"            -> reuse a same-named category or create it
 *   uuid             -> verify it belongs to the same branch
 * Keeping the lookup server-side means a form value can never attach a service
 * to another branch's category.
 */
async function resolveServiceCategory(
  supabase: Awaited<ReturnType<typeof getSupabase>>,
  branchId: string,
  categoryId: string | undefined,
  categoryName: string | undefined,
  dict: Dict
): Promise<{ ok: true; id: string | null } | { ok: false; error: string }> {
  if (!categoryId || categoryId === "none") return { ok: true, id: null };

  if (categoryId !== "new") {
    const { data, error } = await supabase
      .from("service_categories")
      .select("id, branch_id")
      .eq("id", categoryId)
      .maybeSingle();

    if (error || !data || data.branch_id !== branchId) {
      if (error) console.error("[services] category lookup failed", error);
      return { ok: false, error: dict.branchDetail.genericError };
    }
    return { ok: true, id: data.id };
  }

  const name = categoryName?.trim();
  if (!name) return { ok: false, error: dict.branchDetail.categoryRequired };

  const findByName = async () => {
    const { data, error } = await supabase
      .from("service_categories")
      .select("id, name")
      .eq("branch_id", branchId)
      .is("deleted_at", null);

    if (error) {
      console.error("[services] category list failed", error);
      return null;
    }
    return (
      (data ?? []).find(
        (row) => row.name.trim().toLowerCase() === name.toLowerCase()
      ) ?? null
    );
  };

  const existing = await findByName();
  if (existing) return { ok: true, id: existing.id };

  const { data: last } = await supabase
    .from("service_categories")
    .select("sort_order")
    .eq("branch_id", branchId)
    .is("deleted_at", null)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: created, error } = await supabase
    .from("service_categories")
    .insert({
      branch_id: branchId,
      name,
      sort_order: (last?.sort_order ?? -1) + 1,
    })
    .select("id")
    .single();

  if (error || !created) {
    // Two admins may create the same category at the same moment; the unique
    // index rejects the second insert, so reuse the row that won.
    const raced = await findByName();
    if (raced) return { ok: true, id: raced.id };
    if (error) console.error("[services] category insert failed", error);
    return { ok: false, error: dict.branchDetail.genericError };
  }

  return { ok: true, id: created.id };
}

export async function upsertServiceAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = serviceSchema(dict).safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();

  const category = await resolveServiceCategory(
    supabase,
    parsed.data.branch_id,
    parsed.data.category_id,
    parsed.data.category_name,
    dict
  );
  if (!category.ok) return category;

  const { error } = await supabase.from("services").insert({
    branch_id: parsed.data.branch_id,
    name: parsed.data.name,
    price: parsed.data.price,
    has_serial: parsed.data.has_serial,
    serial_number: parsed.data.has_serial
      ? parsed.data.serial_number?.trim() || null
      : null,
    category_id: category.id,
    image_url: parsed.data.image_url || null,
    show_in_store: parsed.data.show_in_store,
  });

  if (error) return { ok: false, error: dict.branchDetail.genericError };

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

export async function updateServiceAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = serviceUpdateSchema(dict).safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();

  const category = await resolveServiceCategory(
    supabase,
    parsed.data.branch_id,
    parsed.data.category_id,
    parsed.data.category_name,
    dict
  );
  if (!category.ok) return category;

  const { error } = await supabase
    .from("services")
    .update({
      name: parsed.data.name,
      price: parsed.data.price,
      has_serial: parsed.data.has_serial,
      serial_number: parsed.data.has_serial
        ? parsed.data.serial_number?.trim() || null
        : null,
      category_id: category.id,
      image_url: parsed.data.image_url || null,
      show_in_store: parsed.data.show_in_store,
    })
    .eq("id", parsed.data.id)
    .eq("branch_id", parsed.data.branch_id);

  if (error) return { ok: false, error: dict.branchDetail.genericError };

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

export async function softDeleteServiceAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = serviceIdSchema().safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const { error } = await supabase
    .from("services")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", parsed.data.id)
    .eq("branch_id", parsed.data.branch_id);

  if (error) return { ok: false, error: dict.branchDetail.genericError };

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

export async function restoreServiceAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = serviceIdSchema().safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const { error } = await supabase
    .from("services")
    .update({ deleted_at: null })
    .eq("id", parsed.data.id)
    .eq("branch_id", parsed.data.branch_id);

  if (error) return { ok: false, error: dict.branchDetail.genericError };

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

// ── Service categories ──────────────────────────────────────────────────────

export async function createServiceCategoryAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = serviceCategorySchema(dict).safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();

  const { data: rows, error: listError } = await supabase
    .from("service_categories")
    .select("id, name")
    .eq("branch_id", parsed.data.branch_id)
    .is("deleted_at", null);

  if (listError) {
    console.error("[service-categories] list failed", listError);
    return { ok: false, error: dict.branchDetail.genericError };
  }

  const wanted = parsed.data.name.toLowerCase();
  if ((rows ?? []).some((row) => row.name.trim().toLowerCase() === wanted)) {
    return { ok: false, error: dict.branchDetail.categoryDuplicate };
  }

  const { data: last } = await supabase
    .from("service_categories")
    .select("sort_order")
    .eq("branch_id", parsed.data.branch_id)
    .is("deleted_at", null)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("service_categories").insert({
    branch_id: parsed.data.branch_id,
    name: parsed.data.name,
    sort_order: (last?.sort_order ?? -1) + 1,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: dict.branchDetail.categoryDuplicate };
    }
    console.error("[service-categories] insert failed", error);
    return { ok: false, error: dict.branchDetail.genericError };
  }

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

export async function renameServiceCategoryAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = renameServiceCategorySchema(dict).safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("service_categories")
    .update({ name: parsed.data.name })
    .eq("id", parsed.data.id)
    .eq("branch_id", parsed.data.branch_id)
    .is("deleted_at", null)
    .select("id");

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: dict.branchDetail.categoryDuplicate };
    }
    console.error("[service-categories] rename failed", error);
    return { ok: false, error: dict.branchDetail.genericError };
  }
  if (!data || data.length === 0) {
    return { ok: false, error: dict.branchDetail.genericError };
  }

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

export async function deleteServiceCategoryAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = serviceCategoryIdSchema(dict).safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();

  // Move the services to "uncategorised" first, so a failed trash never leaves
  // rows pointing at a category the UI no longer offers.
  const { error: detachError } = await supabase
    .from("services")
    .update({ category_id: null })
    .eq("branch_id", parsed.data.branch_id)
    .eq("category_id", parsed.data.id);

  if (detachError) {
    console.error("[service-categories] detach services failed", detachError);
    return { ok: false, error: dict.branchDetail.genericError };
  }

  const { data, error } = await supabase
    .from("service_categories")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", parsed.data.id)
    .eq("branch_id", parsed.data.branch_id)
    .is("deleted_at", null)
    .select("id");

  if (error) {
    console.error("[service-categories] delete failed", error);
    return { ok: false, error: dict.branchDetail.genericError };
  }
  if (!data || data.length === 0) {
    return { ok: false, error: dict.branchDetail.genericError };
  }

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

export async function reorderServiceCategoriesAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = reorderServiceCategoriesSchema(dict).safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const results = await Promise.all(
    parsed.data.ids.map((id, index) =>
      supabase
        .from("service_categories")
        .update({ sort_order: index })
        .eq("id", id)
        .eq("branch_id", parsed.data.branch_id)
    )
  );

  if (results.some((result) => result.error)) {
    console.error(
      "[service-categories] reorder failed",
      results.map((result) => result.error).filter(Boolean)
    );
    return { ok: false, error: dict.branchDetail.genericError };
  }

  refreshBranch(parsed.data.branch_id);
  return { ok: true };
}

// ── Storefront visibility (bulk) ────────────────────────────────────────────

async function setCatalogVisibility(
  table: "products" | "services",
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = catalogVisibilitySchema().safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: dict.branchDetail.genericError };
  }

  const supabase = await getSupabase();
  const { error } = await supabase
    .from(table)
    .update({ show_in_store: parsed.data.visible })
    .in("id", parsed.data.ids);

  if (error) {
    console.error(`[${table}] visibility update failed`, error);
    return { ok: false, error: dict.branchDetail.genericError };
  }

  revalidatePath("/admin/products");
  revalidatePath("/admin/services");
  revalidatePath("/admin/branches");
  return { ok: true };
}

export async function setProductsStoreVisibilityAction(
  input: unknown
): Promise<BranchActionResult> {
  return setCatalogVisibility("products", input);
}

export async function setServicesStoreVisibilityAction(
  input: unknown
): Promise<BranchActionResult> {
  return setCatalogVisibility("services", input);
}

// ── Cash adjustments (Super Admin or branch Admin) ─────────────────────────────────

export async function adjustCashAction(
  input: unknown
): Promise<BranchActionResult> {
  const dict = await getDict();
  const auth = await checkAdmin();
  if (!auth.ok) return auth;

  const parsed = adjustCashSchema(dict).safeParse(input);
  if (!parsed.success) return { ok: false, error: dict.branchDetail.genericError };

  const supabase = await getSupabase();
  const session = await getSessionProfile();
  if (!session) {
    return { ok: false, error: dict.branchDetail.notAuthorized };
  }

  // Check if user is super_admin or has access to this branch
  const { data: isSuper } = await supabase.rpc("is_super_admin");
  if (!isSuper) {
    const { data: access } = await supabase
      .from("branch_user_access")
      .select("branch_id")
      .eq("user_id", session.profile.id)
      .eq("branch_id", parsed.data.branch_id)
      .maybeSingle();
    if (!access) {
      return { ok: false, error: dict.branchDetail.notAuthorized };
    }
  }

  const service = createServiceClient();
  const delta = parsed.data.subtract
    ? -Math.abs(parsed.data.amount)
    : Math.abs(parsed.data.amount);

  // Apply the delta atomically to branches.cash_balance (single source of truth)
  const cash = await adjustBranchCash(service, parsed.data.branch_id, delta);
  if (!cash.ok) return { ok: false, error: dict.branchDetail.genericError };

  const { error: logError } = await service.from("branch_cash_log").insert({
    branch_id: parsed.data.branch_id,
    amount: delta,
    note: parsed.data.note?.trim() || null,
    created_by: session.profile.id,
  });
  if (logError) {
    // Compensate the balance so it stays consistent with the missing log entry
    await adjustBranchCash(service, parsed.data.branch_id, -delta);
    return { ok: false, error: dict.branchDetail.genericError };
  }

  refreshBranch(parsed.data.branch_id);
  revalidatePath("/admin/branches");
  return { ok: true };
}