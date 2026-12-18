"use client";

import { ArrowUpRight, Package } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { createProductSaleAction } from "@/actions/orders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { BranchHomeProduct } from "./types";

/**
 * Product grid + one-click sale. `canSell` is true only while an employee is
 * checked in, matching the previous client behaviour.
 */
export function ProductsSection({
  dict,
  products,
  canSell,
}: {
  dict: Dict;
  products: BranchHomeProduct[];
  canSell: boolean;
}) {
  const d = dict.branchHome;
  const router = useRouter();
  const [pendingProduct, setPendingProduct] =
    useState<BranchHomeProduct | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selling, setSelling] = useState(false);

  return (
    <section className="grid gap-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-semibold">
            {d.productsTitle}
          </h2>
          <p className="text-muted-foreground text-xs">{d.productsQuickHint}</p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/branch/products">
            {d.navProducts}
            <ArrowUpRight className="size-3.5" />
          </Link>
        </Button>
      </div>

      {products.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground flex items-center justify-center gap-2 py-10 text-sm">
            <Package className="size-5" />
            {d.productsEmpty}
          </CardContent>
        </Card>
      ) : (
        <div className="grid max-h-[28rem] gap-3 overflow-y-auto pe-1 sm:grid-cols-2">
          {products.map((p) => {
            const available = p.quantity > 0 && canSell;
            return (
              <div
                key={p.id}
                className="shadow-card overflow-hidden rounded-2xl border bg-card"
              >
                {p.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.photo_url}
                    alt={p.name}
                    className="h-32 w-full object-cover"
                  />
                ) : (
                  <div className="bg-muted text-muted-foreground grid h-32 w-full place-items-center">
                    <Package className="size-6" />
                  </div>
                )}
                <div className="grid gap-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-2 text-sm font-medium">{p.name}</p>
                    <Badge
                      variant={p.quantity > 0 ? "secondary" : "destructive"}
                      className="shrink-0"
                    >
                      {p.quantity > 0
                        ? `${d.stockLabel} ${p.quantity}`
                        : d.outOfStock}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold tabular-nums">
                      {formatMoney(dict, p.price)}
                    </span>
                    <Button
                      size="sm"
                      disabled={!available}
                      onClick={() => {
                        setPendingProduct(p);
                        setConfirmOpen(true);
                      }}
                    >
                      {d.sell}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={confirmOpen}
        onOpenChange={(o) => {
          if (!o && !selling) {
            setConfirmOpen(false);
            setPendingProduct(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{d.confirmSaleTitle}</DialogTitle>
            <DialogDescription>
              {pendingProduct
                ? d.confirmSaleDescription
                    .replace("{name}", pendingProduct.name)
                    .replace("{price}", formatMoney(dict, pendingProduct.price))
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              disabled={selling}
              onClick={() => {
                setConfirmOpen(false);
                setPendingProduct(null);
              }}
            >
              {d.cancel}
            </Button>
            <Button
              disabled={selling}
              onClick={async () => {
                if (!pendingProduct) return;
                setSelling(true);
                const r = await createProductSaleAction({
                  items: [{ product_id: pendingProduct.id, quantity: 1 }],
                });
                setSelling(false);
                if (!r.ok) {
                  toast.error(r.error);
                  return;
                }
                toast.success(d.soldSuccess);
                setConfirmOpen(false);
                setPendingProduct(null);
                router.refresh();
              }}
            >
              {selling ? (
                <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : null}
              {d.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
