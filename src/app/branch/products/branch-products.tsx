"use client";

import {
  Minus,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { BranchPageHeader } from "@/components/branch/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { createProductSaleAction } from "@/actions/orders";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

type Product = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  photo_url: string | null;
};

type CartItem = {
  product: Product;
  quantity: number;
};

export function BranchProducts({
  dict,
  products,
}: {
  dict: Dict;
  branchId: string;
  products: Product[];
}) {
  const router = useRouter();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const p = dict.branchProducts;

  function addToCart(product: Product) {
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.quantity) return prev;
        return prev.map((c) =>
          c.product.id === product.id
            ? { ...c, quantity: c.quantity + 1 }
            : c
        );
      }
      if (product.quantity <= 0) return prev;
      return [...prev, { product, quantity: 1 }];
    });
  }

  function removeFromCart(id: string) {
    setCart((prev) => prev.filter((c) => c.product.id !== id));
  }

  function updateQty(id: string, qty: number) {
    setCart((prev) =>
      prev.map((c) =>
        c.product.id === id
          ? {
              ...c,
              quantity: Math.max(1, Math.min(qty, c.product.quantity)),
            }
          : c
      )
    );
  }

  const filteredProducts = products.filter((product) =>
    product.name.toLowerCase().includes(search.toLowerCase())
  );
  const total = cart.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  async function confirmSale() {
    if (cart.length === 0) return;
    setSubmitting(true);
    const result = await createProductSaleAction({
      items: cart.map((c) => ({
        product_id: c.product.id,
        quantity: c.quantity,
      })),
    });
    setSubmitting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(p.saleSuccess);
    setCart([]);
    router.refresh();
  }

  return (
    <div className="grid gap-6">
      <BranchPageHeader
        icon={Package}
        title={p.title}
        description={p.description}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section className="grid gap-4">
          <div className="relative">
            <Search className="text-muted-foreground absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={p.searchPlaceholder}
              className="bg-background h-10 ps-9"
            />
          </div>

          {products.length === 0 ? (
            <Card>
              <EmptyState
                icon={Package}
                title={p.empty}
                description={p.emptyHint}
              />
            </Card>
          ) : filteredProducts.length === 0 ? (
            <Card>
              <EmptyState
                icon={Search}
                title={p.noResults}
                className="py-10"
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => {
                const inCart = cart.find((c) => c.product.id === product.id);
                const soldOut = product.quantity <= 0;
                return (
                  <Card
                    key={product.id}
                    className="hover:border-primary/25 gap-0 overflow-hidden py-0 transition-shadow hover:shadow-card-hover"
                  >
                    {product.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.photo_url}
                        alt={product.name}
                        className="h-40 w-full object-cover"
                      />
                    ) : (
                      <div className="bg-muted text-muted-foreground grid h-40 w-full place-items-center">
                        <Package className="size-7" />
                      </div>
                    )}

                    <CardContent className="grid gap-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <p className="line-clamp-2 font-semibold">
                          {product.name}
                        </p>
                        <Badge
                          variant={soldOut ? "destructive" : "secondary"}
                          className="shrink-0"
                        >
                          {soldOut
                            ? p.outOfStock
                            : `${p.stockLabel} ${product.quantity}`}
                        </Badge>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-heading text-lg font-bold tabular-nums"
                          dir="ltr"
                        >
                          {formatMoney(dict, product.price)}
                        </span>
                        <Button
                          size="sm"
                          disabled={soldOut}
                          onClick={() => addToCart(product)}
                        >
                          <Plus />
                          {p.addToCart}
                          {inCart ? (
                            <span className="bg-primary-foreground/20 ms-1 rounded-full px-1.5 text-[11px] tabular-nums">
                              {inCart.quantity}
                            </span>
                          ) : null}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        <aside className="lg:sticky lg:top-6">
          <Card className="gap-0 overflow-hidden py-0">
            <div className="bg-muted/40 flex items-center gap-2.5 border-b p-4">
              <span className="bg-primary/10 text-primary grid size-9 place-items-center rounded-xl">
                <ShoppingCart className="size-4" />
              </span>
              <p className="font-heading font-semibold">{p.cart}</p>
              {itemCount > 0 ? (
                <Badge variant="secondary" className="ms-auto">
                  {p.itemsCount.replace("{count}", String(itemCount))}
                </Badge>
              ) : null}
            </div>

            <CardContent className="grid gap-3 p-4">
              {cart.length === 0 ? (
                <div className="text-muted-foreground grid place-items-center gap-1 py-8 text-center">
                  <ShoppingCart className="size-6" />
                  <p className="text-sm font-medium">{p.cartEmpty}</p>
                  <p className="max-w-48 text-xs">{p.cartHint}</p>
                </div>
              ) : (
                <>
                  <div className="grid gap-2">
                    {cart.map((item) => (
                      <div
                        key={item.product.id}
                        className="bg-background grid gap-2 rounded-xl border p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {item.product.name}
                            </p>
                            <p
                              className="text-muted-foreground text-xs tabular-nums"
                              dir="ltr"
                            >
                              {formatMoney(dict, item.product.price)}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="text-destructive hover:text-destructive"
                            aria-label={p.remove}
                            onClick={() => removeFromCart(item.product.id)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              aria-label={p.remove}
                              disabled={item.quantity <= 1}
                              onClick={() =>
                                updateQty(item.product.id, item.quantity - 1)
                              }
                            >
                              <Minus className="size-3.5" />
                            </Button>
                            <Input
                              type="number"
                              min={1}
                              max={item.product.quantity}
                              value={item.quantity}
                              onChange={(e) =>
                                updateQty(
                                  item.product.id,
                                  Number(e.target.value)
                                )
                              }
                              className="h-7 w-14 text-center tabular-nums"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              aria-label={p.addToCart}
                              disabled={item.quantity >= item.product.quantity}
                              onClick={() =>
                                updateQty(item.product.id, item.quantity + 1)
                              }
                            >
                              <Plus className="size-3.5" />
                            </Button>
                          </div>
                          <span
                            className="text-sm font-bold tabular-nums"
                            dir="ltr"
                          >
                            {formatMoney(
                              dict,
                              item.product.price * item.quantity
                            )}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between border-t pt-3 text-base font-bold">
                    <span>{p.total}</span>
                    <span dir="ltr">{formatMoney(dict, total)}</span>
                  </div>

                  <Button
                    size="lg"
                    className="h-11 w-full"
                    disabled={submitting}
                    onClick={confirmSale}
                  >
                    {submitting ? p.selling : p.confirmSale}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
