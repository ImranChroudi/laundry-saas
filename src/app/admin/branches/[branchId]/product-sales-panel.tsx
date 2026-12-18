"use client";

import { useMemo, useState, type ReactNode } from "react";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { ProductSaleRow } from "./types";
import { usePagedRows } from "./use-paged-rows";
import { CrudPanel } from "./crud-panel";

const PAGE_SIZE = 10;

export function ProductSalesPanel({
  dict,
  sales,
}: {
  dict: Dict;
  sales: ProductSaleRow[];
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const { setPage, pageCount, safePage, visible } = usePagedRows(sales, PAGE_SIZE);

  return (
    <CrudPanel
      dict={dict}
      toolbar={
        <p className="text-muted-foreground text-sm">
          {dict.branchDetail.tabProductSales}
        </p>
      }
      empty={sales.length === 0}
      emptyState={
        <div className="grid place-items-center gap-3 py-12 text-center">
          <p className="text-muted-foreground text-sm">
            {dict.branchDetail.productSalesEmpty}
          </p>
        </div>
      }
      page={safePage}
      pageCount={pageCount}
      onPage={setPage}
    >
      <div className="space-y-3">
        {visible.map((s) => (
          <div key={s.id} className="rounded-lg border p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">
                {new Date(s.created_at).toLocaleString()}
              </span>
              <span className="font-bold" dir="ltr">
                {formatMoney(dict, s.total_price)}
              </span>
            </div>
            <button
              className="mt-1 text-xs text-primary underline"
              onClick={() => setExpanded(expanded === s.id ? null : s.id)}
            >
              {expanded === s.id
                ? dict.branchDetail.hideItems
                : dict.branchDetail.showItems}
            </button>
            {expanded === s.id ? (
              <ul className="mt-2 space-y-1 text-sm">
                {s.items.map((it) => (
                  <li key={it.id} className="flex justify-between">
                    <span>
                      {it.product_name} × {it.quantity}
                    </span>
                    <span dir="ltr">
                      {formatMoney(dict, it.unit_price * it.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </div>
    </CrudPanel>
  );
}
