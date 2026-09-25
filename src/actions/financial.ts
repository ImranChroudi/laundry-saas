"use server";

import { requireFinancial } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

export type FinanceTotals = {
  revenue: number;
  unpaid: number;
  orders_count: number;
  paid_orders_count: number;
  expenses: number;
  profit: number;
  cash_balance: number;
};

export type FinanceBranchRow = {
  branch_id: string;
  name: string;
  revenue: number;
  unpaid: number;
  orders_count: number;
  expenses: number;
  cash_balance: number;
};

export type FinanceSeriesRow = {
  date: string;
  revenue: number;
  unpaid: number;
};

export type FinanceExpensesRow = {
  date: string;
  expenses: number;
};

export type FinanceRecentRow = {
  order_number: number;
  branch_name: string;
  total_price: number;
  paid: boolean;
  status: string;
  created_at: string;
};

export type FinanceReport = {
  totals: FinanceTotals;
  previous: FinanceTotals;
  branches: FinanceBranchRow[];
  series: FinanceSeriesRow[];
  expenses_series: FinanceExpensesRow[];
  recent: FinanceRecentRow[];
};

export const FINANCIAL_INTERVALS = ["day", "week", "month", "year"] as const;
export type FinancialInterval = (typeof FINANCIAL_INTERVALS)[number];

function isReport(data: unknown): data is FinanceReport {
  return (
    !!data &&
    typeof data === "object" &&
    "totals" in data &&
    "previous" in data &&
    Array.isArray((data as FinanceReport).series)
  );
}

export async function getFinancialReportAction(args: {
  branchId?: string;
  from?: string;
  to?: string;
  interval?: string;
}) {
  const session = await requireFinancial();
  const dict = await getDict();

  const supabase = await createClient();

  let from: string | null = null;
  let to: string | null = null;

  if (args.from && args.to) {
    if (args.from > args.to) {
      return { ok: false as const, error: dict.reports.startAfterEnd };
    }
    from = args.from;
    to = args.to;
  } else if (args.from || args.to) {
    return { ok: false as const, error: dict.reports.notAuthorized };
  }

  const params: Record<string, unknown> = {
    p_interval: (FINANCIAL_INTERVALS as readonly string[]).includes(
      args.interval ?? ""
    )
      ? args.interval
      : "day",
  };
  if (args.branchId) params.p_branch_id = args.branchId;
  if (from && to) {
    params.p_from = from;
    params.p_to = to;
  }

  const { data, error } = await supabase.rpc("get_finance_report", params);

  if (error) {
    return { ok: false as const, error: dict.financial.genericError };
  }

  if (!isReport(data)) {
    return { ok: false as const, error: dict.financial.genericError };
  }

  return { ok: true as const, data, scope: session.access.branchScope };
}