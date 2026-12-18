import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { GET, POST } from "@/app/api/cron/billing/route";
import {
  reconcilePendingPayments,
  syncBillingLifecycle,
} from "@/lib/billing/service";

vi.mock("@/lib/billing/service", () => ({
  syncBillingLifecycle: vi.fn(),
  reconcilePendingPayments: vi.fn(),
}));

describe("billing cron route", () => {
  const previousSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    process.env.CRON_SECRET = "test-cron-secret";
    vi.mocked(syncBillingLifecycle).mockResolvedValue({
      checked: 2,
      markedPastDue: 1,
      markedUnpaid: 0,
      downgradesApplied: 0,
      failed: 0,
    });
    vi.mocked(reconcilePendingPayments).mockResolvedValue({
      checked: 1,
      completed: 0,
      failed: 0,
    });
  });

  afterEach(() => {
    if (previousSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previousSecret;
  });

  function request(method: "GET" | "POST", auth?: string) {
    return new NextRequest("http://localhost/api/cron/billing", {
      method,
      headers: auth ? { authorization: auth } : undefined,
    });
  }

  it("fails closed when CRON_SECRET is not configured", async () => {
    delete process.env.CRON_SECRET;
    const response = await GET(request("GET", "Bearer undefined"));
    expect(response.status).toBe(401);
    expect(syncBillingLifecycle).not.toHaveBeenCalled();
  });

  it("rejects missing or wrong secrets", async () => {
    expect((await GET(request("GET"))).status).toBe(401);
    expect((await GET(request("GET", "Bearer wrong"))).status).toBe(401);
    expect((await POST(request("POST", "Bearer wrong"))).status).toBe(401);
    expect(syncBillingLifecycle).not.toHaveBeenCalled();
  });

  it("runs lifecycle sync and reconciliation on GET with the bearer secret", async () => {
    const response = await GET(request("GET", "Bearer test-cron-secret"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      lifecycle: {
        checked: 2,
        markedPastDue: 1,
        markedUnpaid: 0,
        downgradesApplied: 0,
        failed: 0,
      },
      reconcile: { checked: 1, completed: 0, failed: 0 },
    });
    expect(syncBillingLifecycle).toHaveBeenCalledTimes(1);
    expect(reconcilePendingPayments).toHaveBeenCalledTimes(1);
  });

  it("supports manual POST with the same secret", async () => {
    const response = await POST(request("POST", "Bearer test-cron-secret"));
    expect(response.status).toBe(200);
    expect(syncBillingLifecycle).toHaveBeenCalledTimes(1);
  });

  it("returns 500 when a job throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(syncBillingLifecycle).mockRejectedValue(new Error("db down"));
    const response = await GET(request("GET", "Bearer test-cron-secret"));
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ ok: false });
  });
});
