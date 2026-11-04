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
    <div className="space-y-6" dir="rtl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">المنتجات</h1>
      </div>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="بحث عن منتج..."
        className="max-w-md"
      />

      {filteredProducts.length === 0 ? (
        <p className="text-sm text-muted-foreground">لا توجد منتجات</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {filteredProducts.map((p) => (
            <Card key={p.id} className="overflow-hidden transition-shadow hover:shadow-lg">
              {p.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.photo_url}
                  alt={p.name}
                  className="h-48 w-full object-cover"
                />
              ) : (
                <div className="grid h-48 w-full place-items-center bg-muted text-muted-foreground">
                  لا توجد صورة
                </div>
              )}
              <CardContent className="space-y-2 p-4">
                <p className="text-lg font-semibold">{p.name}</p>
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>المخزون: {p.quantity}</span>
                  <span className="font-bold text-foreground" dir="ltr">
                    {formatMoney(dict, p.price)}
                  </span>
                </div>
                <Button
                  className="w-full"
                  disabled={p.quantity <= 0}
                  onClick={() => addToCart(p)}
                >
                  إضافة للسلة
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {cart.length > 0 ? (
        <Card className="border-primary/30">
          <CardContent className="space-y-3 p-4">
            <h2 className="text-lg font-semibold">السلة</h2>
            {cart.map((c) => (
              <div
                key={c.product.id}
                className="flex items-center justify-between gap-3 rounded-lg border p-2"
              >
                <div className="flex-1">
                  <p className="font-medium">{c.product.name}</p>
                  <p className="text-sm text-muted-foreground" dir="ltr">
                    {formatMoney(dict, c.product.price)} × {c.quantity}
                  </p>
                </div>
                <input
                  type="number"
                  min={1}
                  max={c.product.quantity}
                  value={c.quantity}
                  onChange={(e) => updateQty(c.product.id, Number(e.target.value))}
                  className="w-16 rounded border px-2 py-1 text-center"
                />
                <span className="font-bold" dir="ltr">
                  {formatMoney(dict, c.product.price * c.quantity)}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => removeFromCart(c.product.id)}
                >
                  حذف
                </Button>
              </div>
            ))}
            <div className="flex items-center justify-between border-t pt-3 text-lg font-bold">
              <span>المجموع</span>
              <span dir="ltr">{formatMoney(dict, total)}</span>
            </div>
            <Button
              className="w-full"
              size="lg"
              disabled={submitting}
              onClick={confirmSale}
            >
              {submitting ? "جاري المعالجة..." : "تأكيد البيع"}
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
