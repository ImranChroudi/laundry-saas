import "server-only";

import type {
  EmployeeRow,
  ExpenseRow,
  ProductRow,
  ServiceCategoryRow,
  ServiceRow,
} from "@/app/admin/branches/[branchId]/types";
import type { BranchRow } from "@/app/admin/branches/branch-form-dialog";
import { fetchAccessibleBranches } from "@/lib/admin/branches";
import type { AdminUser } from "@/lib/auth/guard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { getSupabase } from "@/lib/supabase/server";

const NO_BRANCH = "00000000-0000-0000-0000-000000000000";

/**
 * Read helpers for the admin-wide catalog pages.
 *
 * These queries are scoped by the caller's branch access, not left to RLS:
 * the `products`/`services`/… policies only check the role (`is_admin()`), so
 * an unscoped query would return every organization's rows. Pages call these
 * helpers and only render the result — database access stays here.
 */
export type AdminQuery<T> = {
  rows: T[];
  /** Formatted PostgREST error, or `null` on success. */
  error: string | null;
};

/**
 * Branch ids to restrict a query to, or `null` for a global reader
 * (`super_admin`). An admin without any granted branch gets the sentinel id,
 * so the query returns no rows instead of falling back to "everything".
 */
function scopedBranchIds(session: AdminUser): string[] | null {
  const scope = session.access.branchScope;
  if (scope.isGlobal) return null;
  return scope.branchIds.length > 0 ? scope.branchIds : [NO_BRANCH];
}

function logQueryError(page: string, error: unknown): string {
  const message = formatSupabaseError(error);
  console.error(`[admin/${page}] query failed: ${message}`);
  return message;
}

/** Branch picker options for the admin-wide catalog toolbars. */
export async function fetchAdminBranchOptions(session: AdminUser) {
  const supabase = await getSupabase();
  return fetchAccessibleBranches(supabase, session);
}

export async function fetchAdminProducts(
  session: AdminUser
): Promise<AdminQuery<ProductRow>> {
  const supabase = await getSupabase();
  const ids = scopedBranchIds(session);

  let query = supabase.from("products").select("*");
  if (ids) query = query.in("branch_id", ids);

  const { data, error } = await query.order("name", { ascending: true });

  return {
    rows: (data ?? []) as ProductRow[],
    error: error ? logQueryError("products", error) : null,
  };
}

export async function fetchAdminServices(
  session: AdminUser
): Promise<AdminQuery<ServiceRow>> {
  const supabase = await getSupabase();
  const ids = scopedBranchIds(session);

  let query = supabase.from("services").select("*");
  if (ids) query = query.in("branch_id", ids);

  const { data, error } = await query.order("name", { ascending: true });

  return {
    rows: (data ?? []) as ServiceRow[],
    error: error ? logQueryError("services", error) : null,
  };
}

export async function fetchAdminServiceCategories(
  session: AdminUser
): Promise<AdminQuery<ServiceCategoryRow>> {
  const supabase = await getSupabase();
  const ids = scopedBranchIds(session);

  let query = supabase
    .from("service_categories")
    .select("*")
    .is("deleted_at", null);
  if (ids) query = query.in("branch_id", ids);

  const { data, error } = await query.order("sort_order", {
    ascending: true,
  });

  return {
    rows: (data ?? []) as ServiceCategoryRow[],
    error: error ? logQueryError("service-categories", error) : null,
  };
}

export async function fetchAdminEmployees(
  session: AdminUser
): Promise<AdminQuery<EmployeeRow>> {
  const supabase = await getSupabase();
  const ids = scopedBranchIds(session);

  let query = supabase.from("employees").select("*");
  if (ids) query = query.in("branch_id", ids);

  const { data, error } = await query.order("name", { ascending: true });

  return {
    rows: (data ?? []) as EmployeeRow[],
    error: error ? logQueryError("employees", error) : null,
  };
}

export async function fetchAdminExpenses(
  session: AdminUser
): Promise<AdminQuery<ExpenseRow>> {
  const supabase = await getSupabase();
  const ids = scopedBranchIds(session);

  let query = supabase.from("expenses").select("*");
  if (ids) query = query.in("branch_id", ids);

  const { data, error } = await query.order("created_at", {
    ascending: false,
  });

  return {
    rows: (data ?? []) as ExpenseRow[],
    error: error ? logQueryError("expenses", error) : null,
  };
}

export async function fetchAdminBranches(
  session: AdminUser
): Promise<AdminQuery<BranchRow>> {
  const supabase = await getSupabase();
  const ids = scopedBranchIds(session);

  let query = supabase.from("branches").select("*");
  if (ids) query = query.in("id", ids);

  const { data, error } = await query.order("created_at", {
    ascending: false,
  });

  return {
    rows: (data ?? []) as BranchRow[],
    error: error ? logQueryError("branches", error) : null,
  };
}
