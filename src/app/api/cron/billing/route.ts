import { NextRequest, NextResponse } from "next/server";

import {
  reconcilePendingPayments,
  syncBillingLifecycle,
} from "@/lib/billing/service";

export const dynamic = "force-dynamic";

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization");
  return header === `Bearer ${secret}`;
}

async function run(): Promise<NextResponse> {
  try {
    const lifecycle = await syncBillingLifecycle();
    const reconcile = await reconcilePendingPayments();
    return NextResponse.json({ ok: true, lifecycle, reconcile });
  } catch (error) {
    console.error("[cron/billing] run failed:", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

/** Vercel Cron invokes GET with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return run();
}

/** Manual trigger with the same secret. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return run();
}
