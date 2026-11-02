"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { createProductSaleAction } from "@/actions/orders";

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
  branchId,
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

  function addToCart(p: Product) {
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === p.id);
      if (existing) {
        if (existing.quantity >= p.quantity) return prev;
        return prev.map((c) =>
          c.product.id === p.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      if (p.quantity <= 0) return prev;
      return [...prev, { product: p, quantity: 1 }];
    });
  }

  function removeFromCart(id: string) {
    setCart((prev) => prev.filter((c) => c.product.id !== id));
  }

  function updateQty(id: string, qty: number) {
    setCart((prev) =>
      prev.map((c) =>
        c.product.id === id ? { ...c, quantity: Math.max(1, Math.min(qty, c.product.quantity)) } : c
      )
    );
  }

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );
  const total = cart.reduce((s, c) => s + c.product.price * c.quantity, 0);

  async function confirmSale() {
    if (cart.length === 0) return;
    setSubmitting(true);
    const result = await createProductSaleAction({
      items: cart.map((c) => ({ product_id: c.product.id, quantity: c.quantity })),
    });
    setSubmitting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("تم إتمام البيع");
    setCart([]);
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      <h1 className="text-xl font-bold">المنتجات</h1>
      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="بحث عن منتج..."
        className="mb-2"
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {filteredProducts.map((p) => (
          <Card key={p.id}>
            <CardContent className="p-3">
              {p.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.photo_url} alt={p.name} className="mb-2 h-24 w-full rounded object-cover" />
              ) : null}
              <p className="font-medium">{p.name}</p>
              <p dir="ltr">{formatMoney(dict, p.price)}</p>
              <p className="text-xs text-muted-foreground">المخزون: {p.quantity}</p>
              <Button
                size="sm"
                className="mt-2 w-full"
                disabled={p.quantity <= 0}
                onClick={() => addToCart(p)}
              >
                Add
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {filteredProducts.length === 0 ? (
        <p className="text-sm text-muted-foreground">لا توجد منتجات</p>
      ) : null}
      {cart.length > 0 ? (
        <Card>
          <CardContent className="p-4">
            <h2 className="mb-2 font-semibold">السلة</h2>
            {cart.map((c) => (
              <div key={c.product.id} className="flex items-center justify-between gap-2 py-1">
                <span>{c.product.name}</span>
                <input
                  type="number"
                  min={1}
                  max={c.product.quantity}
                  value={c.quantity}
                  onChange={(e) => updateQty(c.product.id, Number(e.target.value))}
                  className="w-16 rounded border px-1"
                />
                <span dir="ltr">{formatMoney(dict, c.product.price * c.quantity)}</span>
                <Button size="sm" variant="ghost" onClick={() => removeFromCart(c.product.id)}>
                  Remove
                </Button>
              </div>
            ))}
            <div className="mt-2 flex items-center justify-between font-bold">
              <span>المجموع</span>
              <span dir="ltr">{formatMoney(dict, total)}</span>
            </div>
            <Button className="mt-3 w-full" disabled={submitting} onClick={confirmSale}>
              {submitting ? "جاري المعالجة..." : "تأكيد البيع"}
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}