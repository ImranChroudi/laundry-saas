"use client";

import { ClipboardList } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { RecentOrderRow } from "./types";

export function OrdersPanel({
  dict,
  orders,
}: {
  dict: Dict;
  orders: RecentOrderRow[];
}) {
  const d = dict.branchDetail;
  const o = dict.orders;

  if (orders.length === 0) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            icon={ClipboardList}
            title={d.ordersEmpty}
            description={d.ordersActivityHint}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardList className="size-4" />
          {d.recentOrders}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-2.5">
          {orders.map((order) => {
            const status =
              o.statuses[order.status as keyof typeof o.statuses] ?? order.status;
            return (
              <div
                key={order.order_number}
                className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="font-mono text-base font-bold tabular-nums"
                    dir="ltr"
                  >
                    #{order.order_number}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {order.customer?.name || "—"}
                    </p>
                    {order.customer?.phone ? (
                      <p className="text-muted-foreground text-xs" dir="ltr">
                        {order.customer.phone}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-semibold tabular-nums" dir="ltr">
                    {formatMoney(dict, Number(order.total_price))}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={order.paid ? "default" : "secondary"}>
                      {order.paid ? o.paid : o.unpaid}
                    </Badge>
                    <Badge variant="outline">{status}</Badge>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-muted-foreground mt-4 text-xs">
          {dict.branchDetail.ordersActivityHint}
        </p>
      </CardContent>
    </Card>
  );
}