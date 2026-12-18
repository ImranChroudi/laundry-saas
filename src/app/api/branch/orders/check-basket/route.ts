import { requireBranch } from "@/lib/auth/guard";
import { isBasketAvailable } from "@/services/orders.service";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    await requireBranch();

    const body = await request.json();
    const { branchId, basketNumber, excludeOrderId } = body;

    if (!branchId || !basketNumber) {
      return NextResponse.json(
        { error: "Missing branchId or basketNumber" },
        { status: 400 }
      );
    }

    let available: boolean;
    try {
      available = await isBasketAvailable({
        branchId,
        basketNumber,
        excludeOrderId,
      });
    } catch (error) {
      const message =
        error && typeof error === "object" && "message" in error
          ? String((error as { message: unknown }).message)
          : String(error);
      return NextResponse.json({ error: message }, { status: 500 });
    }

    return NextResponse.json({ available });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
