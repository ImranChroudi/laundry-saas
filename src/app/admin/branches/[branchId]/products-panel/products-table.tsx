"use client";

import { Eye, EyeOff, Pencil, Trash2, TriangleAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney } from "@/lib/format";
import { isLowStock } from "@/lib/inventory";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { ProductRow } from "../types";

/** Desktop table for the products of the selected branch(es). */
export function ProductsTable({
  dict,
  products,
  multiBranch,
  branchNames,
  lowStockEnabled,
  enabledFeatures,
  visibilityPending,
  onToggleVisibility,
  onEdit,
  onDelete,
}: {
  dict: Dict;
  products: ProductRow[];
  multiBranch: boolean;
  branchNames: Map<string, string>;
  lowStockEnabled: boolean;
  enabledFeatures: string[];
  visibilityPending: boolean;
  onToggleVisibility: (product: ProductRow) => void;
  onEdit: (product: ProductRow) => void;
  onDelete: (product: ProductRow) => void;
}) {
  return (
    <div className=" overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{dict.branchDetail.productPhoto}</TableHead>
            <TableHead>{dict.branchDetail.productName}</TableHead>
            {multiBranch ? (
              <TableHead>{dict.catalog.branch}</TableHead>
            ) : null}
            <TableHead>{dict.branchDetail.price}</TableHead>
            <TableHead>{dict.orders.quantity}</TableHead>
            {enabledFeatures.includes("online_store") && (
              <TableHead>{dict.branchDetail.showInStore}</TableHead>
            )}
            <TableHead className="text-end">{dict.branches.actions}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                {p.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.photo_url}
                    alt={p.name}
                    className="h-10 w-10 rounded object-cover"
                  />
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell className="font-medium">{p.name}</TableCell>
              {multiBranch ? (
                <TableCell className="text-muted-foreground text-sm">
                  {branchNames.get(p.branch_id) ?? "—"}
                </TableCell>
              ) : null}
              <TableCell dir="ltr">{formatMoney(dict, p.price)}</TableCell>
              <TableCell>
                <span
                  className={
                    lowStockEnabled && isLowStock(p.quantity)
                      ? "text-destructive font-semibold"
                      : ""
                  }
                >
                  {p.quantity}
                </span>
                {lowStockEnabled && isLowStock(p.quantity) ? (
                  <Badge variant="destructive" className="ms-2 gap-1">
                    <TriangleAlert className="size-3" />
                    {dict.branchDetail.lowStock}
                  </Badge>
                ) : null}
              </TableCell>

              {enabledFeatures.includes("online_store") && (
                <TableCell>
                  <button
                    type="button"
                    disabled={visibilityPending}
                    onClick={() => onToggleVisibility(p)}
                    className="hover:bg-muted inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50"
                  >
                    {p.show_in_store ? (
                      <Eye className="text-success size-3.5" />
                    ) : (
                      <EyeOff className="text-muted-foreground size-3.5" />
                    )}
                    {p.show_in_store
                      ? dict.branchDetail.visibleInStore
                      : dict.branchDetail.hiddenFromStore}
                  </button>
                </TableCell>
              )}

              <TableCell className="text-end">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={dict.branchDetail.editProduct}
                  onClick={() => onEdit(p)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={dict.branchDetail.deleteProduct}
                  onClick={() => onDelete(p)}
                >
                  <Trash2 />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
