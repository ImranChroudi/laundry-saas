import { beforeEach, describe, expect, it, vi } from "vitest";

import { updateOrderAction } from "@/actions/orders";

import { FakeDb } from "../helpers/fake-supabase";
import {
  BRANCH_ID,
  CUSTOMER_ID,
  ORDER_ID,
  SERVICE_ID,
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

function updateInput(overrides: Payload = {}): Payload {
  return {
    id: ORDER_ID,
    branch_id: BRANCH_ID,
    customer_id: CUSTOMER_ID,
    status: "pending",
    paid: false,
    payment_method: "cash",
    delivery: false,
    delivery_price: 0,
    items: [
      {
        service_id: SERVICE_ID,
        service_name: "Wash",
        unit_price: 20,
        quantity: 2,
      },
    ],
    subtotal: 40,
    total_price: 40,
    ...overrides,
  };
}

describe("updateOrderAction", () => {
  let db: FakeDb;

  beforeEach(() => {
    db = resetHarness();
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.script("orders:select", {
      data: { id: ORDER_ID, paid: false, total_price: 40 },
      error: null,
    });
    db.script("orders:update", { error: null });
    db.script("order_items:insert", { error: null });
    db.script("branch_cash_log:insert", { error: null });
  });

  describe("happy path", () => {
    it("updates the order, replaces its items and credits cash when newly paid", async () => {
      const result = await updateOrderAction(
        updateInput({ paid: true, delivery_price: 10, total_price: 50 }),
      );

      expect(result).toEqual({ ok: true, orderId: ORDER_ID });

      const order = db.expectOne("orders", "update").payload as Payload;
      expect(order).toMatchObject({
        customer_id: CUSTOMER_ID,
        status: "pending",
        paid: true,
        payment_method: "cash",
        delivery: false,
        delivery_price: 10,
        delivery_address: null,
        subtotal: 40,
        total_price: 50,
        completed_at: null,
      });
      expect(typeof order.paid_at).toBe("string");
      expect(typeof order.updated_at).toBe("string");

      const items = db.expectOne("order_items", "insert").payload as Payload[];
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        order_id: ORDER_ID,
        service_id: SERVICE_ID,
        quantity: 2,
        basket_numbers: [],
      });

      expect(mockFns.adjustBranchCash).toHaveBeenCalledWith(db, BRANCH_ID, 50);
      expect(db.expectOne("branch_cash_log", "insert").payload).toMatchObject({
        branch_id: BRANCH_ID,
        amount: 50,
        note: "Order marked as paid",
        created_by: USER_ID,
        order_id: ORDER_ID,
      });
    });

    it("scopes the existence check to the session branch", async () => {
      await updateOrderAction(updateInput());

      const lookup = db.expectOne("orders", "select");
      expect(lookup.hasFilter("eq", "id", ORDER_ID)).toBe(true);
      expect(lookup.hasFilter("eq", "branch_id", BRANCH_ID)).toBe(true);
    });

    it("replaces the order items without crediting cash when payment is unchanged", async () => {
      db.script("orders:select", {
        data: { id: ORDER_ID, paid: true, total_price: 40 },
      });

      const result = await updateOrderAction(updateInput({ paid: true }));

      expect(result.ok).toBe(true);
      expect(mockFns.adjustBranchCash).not.toHaveBeenCalled();
      expect(db.find("branch_cash_log", "insert")).toHaveLength(0);
    });

    it("does not send paid_at when the payment state did not change", async () => {
      db.script("orders:select", {
        data: { id: ORDER_ID, paid: true, total_price: 40 },
      });

      await updateOrderAction(updateInput({ paid: true }));

      expect(db.expectOne("orders", "update").payload).not.toHaveProperty(
        "paid_at",
      );
    });

    it("reverses cash and clears paid_at when an order is marked unpaid", async () => {
      db.script("orders:select", {
        data: { id: ORDER_ID, paid: true, total_price: 40 },
      });

      const result = await updateOrderAction(updateInput({ paid: false }));

      expect(result.ok).toBe(true);
      const order = db.expectOne("orders", "update").payload as Payload;
      expect(order.paid_at).toBeNull();
      expect(mockFns.adjustBranchCash).toHaveBeenCalledWith(db, BRANCH_ID, -40);
      expect(db.expectOne("branch_cash_log", "insert").payload).toMatchObject({
        amount: -40,
        note: "Order payment reversed",
      });
    });

    it("logs an increase when a paid order total grows", async () => {
      db.script("orders:select", {
        data: { id: ORDER_ID, paid: true, total_price: 40 },
      });

      await updateOrderAction(
        updateInput({ paid: true, delivery_price: 10, total_price: 50 }),
      );

      expect(mockFns.adjustBranchCash).toHaveBeenCalledWith(db, BRANCH_ID, 10);
      expect(db.expectOne("branch_cash_log", "insert").payload).toMatchObject({
        amount: 10,
        note: "Order total increased",
      });
    });

    it("logs a decrease when a paid order total shrinks", async () => {
      db.script("orders:select", {
        data: { id: ORDER_ID, paid: true, total_price: 60 },
      });

      await updateOrderAction(
        updateInput({ paid: true, delivery_price: 10, total_price: 50 }),
      );

      expect(mockFns.adjustBranchCash).toHaveBeenCalledWith(db, BRANCH_ID, -10);
      expect(db.expectOne("branch_cash_log", "insert").payload).toMatchObject({
        amount: -10,
        note: "Order total decreased",
      });
    });

    it("stamps completed_at when the order is completed", async () => {
      await updateOrderAction(updateInput({ status: "completed" }));

      const order = db.expectOne("orders", "update").payload as Payload;
      expect(order.status).toBe("completed");
      expect(typeof order.completed_at).toBe("string");
    });

    it("revalidates the orders, customers and home routes", async () => {
      await updateOrderAction(updateInput());

      expect(
        mockFns.revalidatePath.mock.calls.map((call) => call[0]),
      ).toEqual(["/branch/orders", "/branch/customers", "/"]);
    });

    it("does not clear pickup_at when the edit has no pickup time", async () => {
      const result = await updateOrderAction(updateInput());

      expect(result.ok).toBe(true);
      // Current behaviour: `pickup_at` is only spread into the update when a
      // value is set, so clearing a scheduled pickup in the form leaves the
      // old timestamp in the database (reported as a gap, not fixed here).
      expect(db.expectOne("orders", "update").payload).not.toHaveProperty(
        "pickup_at",
      );
    });

    it("re-occupies baskets for the replacement items", async () => {
      db.script("order_items:select", { data: [{ id: "item-1" }] });
      db.script("basket_occupied:insert", { error: null });

      const result = await updateOrderAction(
        updateInput({
          items: [
            {
              service_id: SERVICE_ID,
              service_name: "Wash",
              unit_price: 20,
              quantity: 1,
              basket_numbers: ["7"],
            },
          ],
          subtotal: 20,
          total_price: 20,
        }),
      );

      expect(result.ok).toBe(true);
      const basketDelete = db.expectOne("basket_occupied", "delete");
      // Same suspicious filter as `deleteOrderAction`: `order_item_id` is
      // compared against the order id instead of the order's item ids.
      expect(basketDelete.hasFilter("eq", "order_item_id", ORDER_ID)).toBe(true);
      expect(db.expectOne("basket_occupied", "insert").payload).toEqual([
        {
          branch_id: BRANCH_ID,
          basket_number: "7",
          order_item_id: "item-1",
        },
      ]);
    });
  });

  describe("validation", () => {
    it("rejects an update without items before touching the database", async () => {
      const result = await updateOrderAction(updateInput({ items: [] }));

      expect(result).toEqual({
        ok: false,
        error: dict.orders.atLeastOneService,
      });
      expect(db.find("orders", "select")).toHaveLength(0);
    });

    it("rejects an update with a malformed id before touching the database", async () => {
      const result = await updateOrderAction(updateInput({ id: "nope" }));

      expect(result.ok).toBe(false);
      expect(db.find("orders", "select")).toHaveLength(0);
    });
  });

  describe("authorization", () => {
    it("fails when the session has no branch", async () => {
      mockFns.requireBranch.mockResolvedValue(makeSession({ branch: null }));

      const result = await updateOrderAction(updateInput());

      expect(result).toEqual({
        ok: false,
        error: dict.orders.unauthorized,
      });
      expect(db.queries).toHaveLength(0);
    });

    it("fails when the branch has no employee to attribute the order to", async () => {
      db.script("attendance:select", { data: null });

      const result = await updateOrderAction(updateInput());

      expect(result).toEqual({
        ok: false,
        error: dict.orders.noEmployeeRegistered,
      });
      expect(db.find("orders", "select")).toHaveLength(0);
    });
  });

  describe("missing order", () => {
    it("returns not found when the order does not exist", async () => {
      db.script("orders:select", { data: null, error: null });

      const result = await updateOrderAction(updateInput());

      expect(result).toEqual({ ok: false, error: dict.orders.notFound });
      expect(db.find("orders", "update")).toHaveLength(0);
      expect(mockFns.revalidatePath).not.toHaveBeenCalled();
    });

    it("returns not found when the lookup errors (e.g. another branch / RLS)", async () => {
      db.script("orders:select", {
        data: null,
        error: { message: "no rows", code: "PGRST116" },
      });

      const result = await updateOrderAction(updateInput());

      expect(result).toEqual({ ok: false, error: dict.orders.notFound });
      expect(db.find("orders", "update")).toHaveLength(0);
    });
  });

  describe("persistence failures", () => {
    it("returns a generic error when the order update fails", async () => {
      db.script("orders:update", { error: { message: "boom" } });

      const result = await updateOrderAction(updateInput());

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(db.find("order_items", "delete")).toHaveLength(0);
      expect(mockFns.revalidatePath).not.toHaveBeenCalled();
    });

    it("returns a generic error when replacing the items fails", async () => {
      db.script("order_items:insert", { error: { message: "items boom" } });

      const result = await updateOrderAction(updateInput());

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(mockFns.revalidatePath).not.toHaveBeenCalled();
    });

    it("returns a generic error and logs nothing when the cash delta fails", async () => {
      mockFns.adjustBranchCash.mockResolvedValue({
        ok: false,
        error: "CASH_CONFLICT",
      });

      const result = await updateOrderAction(
        updateInput({ paid: true, delivery_price: 10, total_price: 50 }),
      );

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(db.find("branch_cash_log", "insert")).toHaveLength(0);
      expect(mockFns.revalidatePath).not.toHaveBeenCalled();
    });

    it("rejects an unknown customer number", async () => {
      db.script("customers:select", { data: null });

      const result = await updateOrderAction(
        updateInput({ customer_id: null, customer_number: 999 }),
      );

      expect(result).toEqual({
        ok: false,
        error: dict.orders.customerNotFoundByNumber,
      });
      expect(db.find("orders", "update")).toHaveLength(0);
    });
  });
});
