import { requireBranch } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

import { BranchProducts } from "./branch-products";

export const dynamic = "force-dynamic";

export default async function BranchProductsPage() {
  const [session, dict] = await Promise.all([requireBranch(), getDict()]);
  let products: { id: string; name: string; price: number; quantity: number; photo_url: string | null }[] = [];
  if (session.branch) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("products")
      .select("id, name, price, quantity, photo_url")
      .eq("branch_id", session.branch.id)
      .eq("is_deleted", false)
      .order("name", { ascending: true });
    products = (data ?? []).map((p) => ({ ...p, price: Number(p.price) }));
  }
  return (
    <BranchProducts
      dict={dict}
      branchId={session.branch?.id ?? ""}
      products={products}
    />
  );
}