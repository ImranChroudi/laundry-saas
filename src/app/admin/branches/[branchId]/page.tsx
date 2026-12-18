import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BranchDetailBoard } from "./branch-detail-board";
import type { BranchSectionErrors } from "./branch-detail-board";
import type { AttendanceRow, RecentOrderRow, CounterRow } from "./types";

import { requireOperational, canAccessBranch } from "@/lib/auth/guard";
import { canOperate } from "@/lib/auth/roles";
import { getEnabledFeatures } from "@/lib/features-server";
import { utcToday, utcYesterday } from "@/lib/dates";
import { getDict } from "@/lib/i18n/get-dictionary";
import { getSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "تفاصيل الفرع — دار الغسيل",
};

export default async function BranchDetailPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const session = await requireOperational();
  if (!canAccessBranch(session, branchId)) notFound();
  const dict = await getDict();
  const enabledFeatures = await getEnabledFeatures(
    session.profile.organization_id,
    session.profile.role
  );

  const supabase = await getSupabase();

  const today = utcToday();
  const yesterday = utcYesterday();

  const [
    { data: branch, error: branchError },
    employeesResult,
    servicesResult,
    categoriesResult,
    expensesResult,
    productsResult,
    productSalesResult,
    logsResult,
    attendanceResult,
    punchesResult,
    isSuperResult,
    ordersResult,
    counterResult,
  ] = await Promise.all([
    supabase
      .from("branches")
      .select("*")
      .eq("id", branchId)
      .maybeSingle(),
    supabase
      .from("employees")
      .select("*")
      .eq("branch_id", branchId)
      .order("name", { ascending: true }),
    supabase
      .from("services")
      .select("*")
      .eq("branch_id", branchId)
      .order("name", { ascending: true }),
    supabase
      .from("service_categories")
      .select("*")
      .eq("branch_id", branchId)
      .is("deleted_at", null)
      .order("sort_order", { ascending: true }),
    supabase
      .from("expenses")
      .select("*")
      .eq("branch_id", branchId)
      .order("created_at", { ascending: false }),
    supabase
      .from("products")
      .select("*")
      .eq("branch_id", branchId)
      .order("name", { ascending: true }),
    supabase
      .from("product_sales")
      .select("*, product_sale_items(*)")
      .eq("branch_id", branchId)
      .order("created_at", { ascending: false }),
    supabase
      .from("branch_cash_log")
      .select("*")
      .eq("branch_id", branchId)
      .is("order_id", null)
      // Hide automatic product-sale entries so this stays a manual adjustment log.
      .or("note.is.null,note.neq.Product sale")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("attendance")
      .select(
        "id, date, first_login, last_logout, employee:employees(name, matricule, is_active)"
      )
      .eq("branch_id", branchId)
      .in("date", [today, yesterday])
      .order("date", { ascending: false }),
    supabase
      .from("attendance_punches")
      .select(
        "id, punch_type, punched_at, employee:employees(name, matricule)"
      )
      .eq("branch_id", branchId)
      .order("punched_at", { ascending: false })
      .limit(25),
    supabase.rpc("is_super_admin"),
    supabase
      .from("orders")
      .select(
        "order_number, status, paid, total_price, created_at, customer:customers(name, phone)"
      )
      .eq("branch_id", branchId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("branch_order_counters")
      .select("branch_id, current_order_number")
      .eq("branch_id", branchId)
      .maybeSingle(),
  ]);



  if (branchError || !branch) {
    if (branchError) {
      console.error(
        `[branch-detail] branch query failed for ${branchId}`,
        branchError
      );
    }
    notFound();
  }

  // Ensure branch_order_counters exists for this branch
  let counterData = counterResult.data;
  if (!counterData) {
    // Check if orders exist to determine starting number
    const { data: maxOrder } = await supabase
      .from("orders")
      .select("order_number")
      .eq("branch_id", branchId)
      .order("order_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    
    const startNumber = maxOrder?.order_number ?? 0;
    
    const { data: newCounter, error: createCounterError } = await supabase
      .from("branch_order_counters")
      .insert({
        branch_id: branchId,
        current_order_number: startNumber,
      })
      .select("branch_id, current_order_number")
      .maybeSingle();
    
    if (!createCounterError && newCounter) {
      counterData = newCounter;
    }
  }

  // Normalize the counter row for the board (branch name comes from the branch
  // query above, so the panel never has to join branches itself).
  const counterRow: CounterRow | null = counterData
    ? {
        branch_id: counterData.branch_id,
        branch_name: branch.name,
        is_active: branch.is_active,
        current_order_number: Number(counterData.current_order_number),
      }
    : null;

  if (categoriesResult.error) {
    console.error(
      `[branch-detail] service categories query failed for ${branchId}`,
      categoriesResult.error
    );
  }

  const errors: BranchSectionErrors = {
    employees: !!employeesResult.error,
    services: !!servicesResult.error,
    expenses: !!expensesResult.error,
    products: !!productsResult.error,
    cashLog: !!logsResult.error,
    attendance: !!attendanceResult.error,
    punches: !!punchesResult.error,
    orders: !!ordersResult.error,
    counter: !!counterResult.error,
    permissions: !!isSuperResult.error,
    cash: false,
  };

  for (const [key, result] of Object.entries({
    employees: employeesResult,
    services: servicesResult,
    expenses: expensesResult,
    cashLog: logsResult,
    attendance: attendanceResult,
    punches: punchesResult,
    orders: ordersResult,
    counter: counterResult,
    permissions: isSuperResult,
  })) {
    if (result.error) {
      console.error(`[branch-detail] ${String(key)} query failed for ${branchId}`, result.error);
    }
  }

  const attendanceRows = (attendanceResult.data ?? []) as AttendanceRow[];
  const todayAttendance = attendanceRows.filter((row) => row.date === today);
  const yesterdayAttendance = attendanceRows.filter(
    (row) => row.date === yesterday
  );

  return (
    <BranchDetailBoard
      dict={dict}
      branch={branch}
      enabledFeatures={enabledFeatures}
      employees={employeesResult.data ?? []}
      services={servicesResult?.data ?? []}
      categories={categoriesResult?.data ?? []}
      expenses={expensesResult.data ?? []}
      products={productsResult.data ?? []}
      productSales={(productSalesResult.data ?? []).map((sale) => ({
        id: sale.id,
        branch_id: sale.branch_id,
        employee_id: sale.employee_id,
        total_price: Number(sale.total_price),
        created_at: sale.created_at,
        items: (sale.product_sale_items ?? []).map((item) => ({
          id: item.id,
          product_name: item.product_name,
          unit_price: Number(item.unit_price),
          quantity: item.quantity,
        })),
      }))}
      logs={logsResult.data ?? []}
      orders={(ordersResult.data ?? []) as RecentOrderRow[]}
      todayAttendance={todayAttendance}
      yesterdayAttendance={yesterdayAttendance}
      punches={punchesResult.data ?? []}
      counter={counterRow}
      cash={
        branch.cash_balance === undefined
          ? null
          : { branch_id: branch.id, balance: branch.cash_balance }
      }
      canAdjustCash={canOperate(session.profile.role)}
      canManageCounter={canOperate(session.profile.role)}
      errors={errors}
    />
  );
}