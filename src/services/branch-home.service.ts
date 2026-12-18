import "server-only";

import { formatSupabaseError } from "@/lib/supabase/errors";
import { createServiceClient } from "@/lib/supabase/service";

import type {
  BranchHomeAttendance,
  BranchHomeProduct,
} from "@/app/branch/branch-home/types";

export type BranchHomeData = {
  todayAttendance: BranchHomeAttendance[];
  products: BranchHomeProduct[];
};

/**
 * Data for the branch homepage.
 *
 * Takes plain arguments and creates its own client: it never reads
 * `cookies()`, `headers()` or `auth()`. That is exactly what Next's
 * `"use cache"` requires, so this function can later be annotated without
 * moving code:
 *
 *   "use cache";
 *   cacheLife("minutes");
 *   cacheTag(`branch-home:${branchId}`);
 *
 * `branchId` must come from `requireBranch()`. The caller has already proven
 * the employee belongs to that branch, which is why the service client is
 * safe here and keeps the loader independent from the request.
 */
export async function loadBranchHomeData(
  branchId: string,
  localDate: string
): Promise<BranchHomeData> {
  const supabase = createServiceClient();

  const [attendance, products] = await Promise.all([
    supabase
      .from("attendance")
      .select("id, employee_id, first_login, last_logout")
      .eq("branch_id", branchId)
      .eq("date", localDate),
    supabase
      .from("products")
      .select("id, name, price, quantity, photo_url")
      .eq("branch_id", branchId)
      .eq("is_deleted", false)
      .order("name", { ascending: true }),
  ]);

  if (attendance.error) {
    console.error(
      `[branch-home] attendance query failed: ${formatSupabaseError(
        attendance.error
      )}`
    );
  }
  if (products.error) {
    console.error(
      `[branch-home] products query failed: ${formatSupabaseError(
        products.error
      )}`
    );
  }

  return {
    todayAttendance: attendance.data ?? [],
    products: (products.data ?? []).map((product) => ({
      ...product,
      price: Number(product.price),
    })),
  };
}
