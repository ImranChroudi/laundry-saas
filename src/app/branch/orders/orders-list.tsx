"use client";

import Link from "next/link";
import {
  Search,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  ShoppingBag,
  Receipt,
} from "lucide-react";
import { useState, useMemo, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

import { deleteOrderAction } from "@/actions/orders";

type Order = {
  id: string;
  order_number: number;
  customer_id: string | null;
  status: string;
  paid: boolean;
  total_price: number;
  created_at: string;
  customers: { name: string; phone: string | null } | null;
};

const STATUS_VARIANTS: Record<string, "success" | "info" | "warning" | "destructive" | "outline"> = {
  pending: "warning",
  ready: "info",
  completed: "success",
  cancelled: "destructive",
};

export function OrdersList({
  dict,
  orders,
  branchId,
}: {
  dict: Dict;
  orders: Order[];
  branchId: string;
}) {
  const o = dict.orders;
  const [searchQuery, setSearchQuery] = useState("");
  const [toDelete, setToDelete] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const startTransition = useTransition()[1];

  const filteredOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.order_number.toString().includes(searchQuery) ||
          order.customers?.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          order.customers?.phone?.includes(searchQuery)
      ),
    [orders, searchQuery]
  );

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
  const paginatedOrders = useMemo(
    () =>
      filteredOrders.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
      ),
    [filteredOrders, currentPage]
  );

  const handleDelete = () => {
    if (!toDelete) return;
    startTransition(async () => {
      setDeleting(true);
      const result = await deleteOrderAction({ id: toDelete.id, branch_id: branchId });
      setDeleting(false);
      setToDelete(null);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success(o.deletedSuccess);
      window.location.reload();
    });
  };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold">{o.title}</h1>
          <p className="text-muted-foreground text-sm">{o.description}</p>
        </div>
        <Link href="/branch/orders/new">
          <Button size="lg">
            <Plus />
            {o.add}
          </Button>
        </Link>
      </div>

      {orders.length === 0 ? (
        <Card>
          <EmptyState
            icon={ShoppingBag}
            title={o.empty}
            description={o.emptyAction}
            action={
              <Link href="/branch/orders/new">
                <Button>
                  <Plus />
                  {o.add}
                </Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <Card>
          <CardContent className="space-y-4">
            <div className="relative w-full sm:w-80">
              <Search className="text-muted-foreground absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2" />
              <Input
                placeholder={o.searchPlaceholder}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 pe-4 ps-9"
              />
            </div>

            {filteredOrders.length === 0 && searchQuery ? (
              <EmptyState icon={Search} title={o.noResults} className="py-10" />
            ) : filteredOrders.length === 0 ? (
              <EmptyState icon={Receipt} title={o.empty} className="py-10" />
            ) : (
              <div className="grid gap-2.5">
                {paginatedOrders.map((order) => {
                  const statusVariant =
                    STATUS_VARIANTS[order.status] ?? "outline";
                  const statusLabel =
                    (o.statuses as Record<string, string>)[order.status] ??
                    order.status;
                  return (
                    <div
                      key={order.id}
                      className="animate-fade-in-up flex flex-col gap-3 rounded-xl border bg-card p-3.5 transition-shadow hover:shadow-card sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted font-mono text-sm font-bold text-muted-foreground">
                          #{order.order_number}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate font-semibold">
                              {order.customers ? order.customers.name : o.customerIdRequired}
                            </p>
                            <Badge variant={statusVariant}>{statusLabel}</Badge>
                          </div>
                          {order.customers?.phone ? (
                            <p dir="ltr" className="text-muted-foreground mt-0.5 text-xs text-start">
                              {order.customers.phone}
                            </p>
                          ) : (
                            <p className="text-muted-foreground mt-0.5 text-xs">
                              {new Date(order.created_at).toLocaleDateString(
                                dict.branches.dateLocale || "ar-MA",
                                {
                                  day: "2-digit",
                                  month: "2-digit",
                                  year: "numeric",
                                }
                              )}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <p className="flex items-baseline gap-1 text-base font-bold tabular-nums">
                          {formatMoney(dict, order.total_price)}
                          <span className="text-muted-foreground text-xs font-normal">
                            {o.currency}
                          </span>
                          <Badge
                            variant={order.paid ? "success" : "secondary"}
                            className="ms-1"
                          >
                            {order.paid ? o.paid : o.unpaid}
                          </Badge>
                        </p>
                        <div className="flex items-center gap-1">
                          <Link href={`/branch/orders/new?edit=${order.id}`}>
                            <Button variant="ghost" size="icon-sm" title={o.edit}>
                              <Pencil />
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setToDelete(order)}
                            title={o.delete}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {totalPages > 1 ? (
              <div className="flex items-center justify-between">
                <p className="text-muted-foreground text-sm">
                  {o.pageOf
                    .replace("{current}", currentPage.toString())
                    .replace("{total}", totalPages.toString())}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                  >
                    <ChevronRight />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                  >
                    <ChevronLeft />
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {o.deleteTitle.replace(
                "{number}",
                toDelete?.order_number.toString() ?? ""
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>{o.deleteDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{o.cancel}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={deleting} onClick={handleDelete}>
              {deleting ? <Loader2 className="animate-spin" /> : null}
              {o.deleteConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}