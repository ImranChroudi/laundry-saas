import { beforeEach, describe, expect, it, vi } from "vitest";

import { deleteOrderAction } from "@/actions/orders";

import { FakeDb } from "../helpers/fake-supabase";
import {
  BRANCH_ID,
  ORDER_ID,
  USER_ID,
  dict,
  makeSession,
  mockFns,
  resetHarness,
} from "../helpers/harness";

vi.mock("next/cache", async () => {
  const { mockFns } = await import("../helpers/harness");
  return { revalidatePath: mockFns.revalidatePath };
});

vi.mock("@/lib/auth/guard", async () => {
  const { mockFns } = await import("../helpers/harness");
  return { requireBranch: mockFns.requireBranch };
});

vi.mock("@/lib/attendance", async () => {
  const { mockFns } = await import("../helpers/harness");
  return { assertBranchReadyForOrder: mockFns.assertBranchReadyForOrder };
});

vi.mock("@/lib/cash", async () => {
  const { mockFns } = await import("../helpers/harness");
  return { adjustBranchCash: mockFns.adjustBranchCash };
});

vi.mock("@/lib/supabase/server", async () => {
  const { mockFns } = await import("../helpers/harness");
  return { getSupabase: mockFns.getSupabase };
});

vi.mock("@/lib/supabase/service", async () => {
  const { mockFns } = await import("../helpers/harness");
  return { createServiceClient: mockFns.createServiceClient };
});

vi.mock("@/lib/i18n/get-dictionary", async () => {
  const { dictionaries } = await import("@/lib/i18n/dictionaries");
  return { getDict: async () => dictionaries.ar };
});

type Payload = Record<string, unknown>;

const deleteInput = { id: ORDER_ID, branch_id: BRANCH_ID };

describe("deleteOrderAction", () => {
  let db: FakeDb;

  beforeEach(() => {
    db = resetHarness();
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.script("orders:select", {
      data: { id: ORDER_ID, paid: false, total_price: 40 },
      error: null,
    });
    db.script("orders:update", { error: null });
    db.script("branch_cash_log:insert", { error: null });
  });

  describe("happy path", () => {
    it("soft-deletes an unpaid order", async () => {
      const result = await deleteOrderAction(deleteInput);

      expect(result).toEqual({ ok: true });

      const softDelete = db.expectOne("orders", "update");
      const payload = softDelete.payload as Payload;
      expect(payload.deleted_by).toBe(USER_ID);
      expect(typeof payload.deleted_at).toBe("string");
      expect(Number.isNaN(Date.parse(payload.deleted_at as string))).toBe(false);
      expect(softDelete.hasFilter("eq", "id", ORDER_ID)).toBe(true);

      expect(mockFns.adjustBranchCash).not.toHaveBeenCalled();
      expect(db.find("branch_cash_log", "insert")).toHaveLength(0);
    });

    it("scopes the lookup to the session branch", async () => {
      await deleteOrderAction(deleteInput);

      const lookup = db.expectOne("orders", "select");
      expect(lookup.hasFilter("eq", "id", ORDER_ID)).toBe(true);
      expect(lookup.hasFilter("eq", "branch_id", BRANCH_ID)).toBe(true);
    });

    it("deletes basket_occupied rows filtered by `order_item_id`", async () => {
      await deleteOrderAction(deleteInput);

      // Current behaviour: the delete filters `order_item_id` by the *order*
      // id. Those columns do not reference each other, so this likely releases
      // no rows for real data (reported as a possible bug in the test report).
      const release = db.expectOne("basket_occupied", "delete");
      expect(release.hasFilter("eq", "order_item_id", ORDER_ID)).toBe(true);
    });

    it("reverses cash and logs it for a paid order", async () => {
      db.script("orders:select", {
        data: { id: ORDER_ID, paid: true, total_price: 40 },
      });

      const result = await deleteOrderAction(deleteInput);

      expect(result).toEqual({ ok: true });
      expect(mockFns.adjustBranchCash).toHaveBeenCalledWith(db, BRANCH_ID, -40);
      expect(db.expectOne("branch_cash_log", "insert").payload).toMatchObject({
        branch_id: BRANCH_ID,
        amount: -40,
        note: "Order deleted (cash reversed)",
        created_by: USER_ID,
        order_id: ORDER_ID,
      });
      expect(db.find("orders", "update")).toHaveLength(1);
    });

    it("revalidates the orders list and the home route", async () => {
      await deleteOrderAction(deleteInput);

      expect(
        mockFns.revalidatePath.mock.calls.map((call) => call[0]),
      ).toEqual(["/branch/orders", "/"]);
    });
  });

  describe("validation", () => {
    it("rejects an empty payload", async () => {
      const result = await deleteOrderAction({});

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(db.find("orders", "select")).toHaveLength(0);
    });

    it("requires both the id and a branch id", async () => {
      const result = await deleteOrderAction({ id: ORDER_ID });

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(db.find("orders", "select")).toHaveLength(0);
    });
  });

  describe("authorization", () => {
    it("fails when the session has no branch", async () => {
      mockFns.requireBranch.mockResolvedValue(makeSession({ branch: null }));

      const result = await deleteOrderAction(deleteInput);

      expect(result).toEqual({
        ok: false,
        error: dict.orders.unauthorized,
      });
      expect(db.queries).toHaveLength(0);
    });
  });

  describe("missing order", () => {
    it("returns not found when the order does not exist", async () => {
      db.script("orders:select", { data: null, error: null });

      const result = await deleteOrderAction(deleteInput);

      expect(result).toEqual({ ok: false, error: dict.orders.notFound });
      expect(db.find("orders", "update")).toHaveLength(0);
      expect(db.find("basket_occupied", "delete")).toHaveLength(0);
      expect(mockFns.revalidatePath).not.toHaveBeenCalled();
    });

    it("returns not found when the lookup errors (e.g. another branch / RLS)", async () => {
      db.script("orders:select", {
        data: null,
        error: { message: "no rows", code: "PGRST116" },
      });

      const result = await deleteOrderAction(deleteInput);

      expect(result).toEqual({ ok: false, error: dict.orders.notFound });
      expect(db.find("orders", "update")).toHaveLength(0);
    });
  });

  describe("persistence failures", () => {
    it("returns a generic error when the soft delete fails", async () => {
      db.script("orders:update", { error: { message: "delete boom" } });

      const result = await deleteOrderAction(deleteInput);

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(mockFns.revalidatePath).not.toHaveBeenCalled();
    });

    it("does not soft-delete when the cash reversal fails", async () => {
      db.script("orders:select", {
        data: { id: ORDER_ID, paid: true, total_price: 40 },
      });
      mockFns.adjustBranchCash.mockResolvedValue({
        ok: false,
        error: "CASH_CONFLICT",
      });

      const result = await deleteOrderAction(deleteInput);

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(db.find("orders", "update")).toHaveLength(0);
      expect(db.find("branch_cash_log", "insert")).toHaveLength(0);
      expect(mockFns.revalidatePath).not.toHaveBeenCalled();
    });

    it("still deletes when the cash log write fails", async () => {
      db.script("orders:select", {
        data: { id: ORDER_ID, paid: true, total_price: 40 },
      });
      db.script("branch_cash_log:insert", { error: { message: "log boom" } });

      const result = await deleteOrderAction(deleteInput);

      expect(result).toEqual({ ok: true });
      expect(db.find("orders", "update")).toHaveLength(1);
    });
  });
});
