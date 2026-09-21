import { createClient } from "@/lib/supabase/server";
import { requireBranch } from "@/lib/auth/guard";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    await requireBranch();
    const supabase = await createClient();

    const body = await request.json();
    const { branchId, basketNumber, excludeOrderId } = body;

    if (!branchId || !basketNumber) {
      return NextResponse.json(
        { error: "Missing branchId or basketNumber" },
        { status: 400 }
      );
    }

    let query = supabase
      .from("basket_occupied")
      .select("id, order_item_id")
      .eq("branch_id", branchId)
      .eq("basket_number", basketNumber);

    if (excludeOrderId) {
      // Get order item IDs for the excluded order
      const { data: items } = await supabase
        .from("order_items")
        .select("id")
        .eq("order_id", excludeOrderId);

      if (items && items.length > 0) {
        const excludeIds = items.map((i) => i.id);
        query = query.not("order_item_id", "in", `(${excludeIds.join(",")})`);
      }
    }

    const { data, error } = await query.maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ available: !data });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}