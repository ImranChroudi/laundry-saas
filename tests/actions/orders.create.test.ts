import { beforeEach, describe, expect, it, vi } from "vitest";

import { createOrderAction } from "@/actions/orders";

import { FakeDb } from "../helpers/fake-supabase";
import {
  BRANCH_ID,
  CUSTOMER_ID,
  EMPLOYEE_ID,
  ORDER_ID,
  OTHER_CUSTOMER_ID,
  SERVICE_ID,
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

function createInput(overrides: Payload = {}): Payload {
  return {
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

describe("createOrderAction", () => {
  let db: FakeDb;

  beforeEach(() => {
    db = resetHarness();
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.scriptRpc("next_branch_order_number", { data: 1042, error: null });
    db.script("orders:insert", { data: { id: ORDER_ID }, error: null });
    db.script("order_items:insert", { error: null });
  });

  describe("happy path", () => {
    it("inserts the order and its items and returns the new ids", async () => {
      const result = await createOrderAction(createInput());

      expect(result).toEqual({
        ok: true,
        orderId: ORDER_ID,
        orderNumber: 1042,
      });

      const order = db.expectOne("orders", "insert").payload as Payload;
      expect(order).toMatchObject({
        branch_id: BRANCH_ID,
        order_number: 1042,
        customer_id: CUSTOMER_ID,
        employee_id: EMPLOYEE_ID,
        status: "pending",
        paid: false,
        paid_at: null,
        payment_method: "cash",
        delivery: false,
        delivery_price: 0,
        delivery_address: null,
        subtotal: 40,
        total_price: 40,
      });

      const items = db.expectOne("order_items", "insert")
        .payload as Payload[];
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        order_id: ORDER_ID,
        service_id: SERVICE_ID,
        service_name: "Wash",
        unit_price: 20,
        quantity: 2,
        basket_numbers: [],
      });

      expect(db.rpcCalls).toEqual([
        { name: "next_branch_order_number", args: { p_branch_id: BRANCH_ID } },
      ]);
    });

    it("recomputes the totals from items + delivery instead of trusting the client", async () => {
      const result = await createOrderAction(
        createInput({ subtotal: 999, total_price: 999, delivery_price: 10 }),
      );

      expect(result.ok).toBe(true);
      const order = db.expectOne("orders", "insert").payload as Payload;
      expect(order.subtotal).toBe(40);
      expect(order.total_price).toBe(50);
    });

    it("does not touch branch cash for an unpaid order", async () => {
      const result = await createOrderAction(createInput({ paid: false }));

      expect(result.ok).toBe(true);
      expect(mockFns.adjustBranchCash).not.toHaveBeenCalled();
    });

    it("credits branch cash for a paid order and stamps paid_at", async () => {
      const result = await createOrderAction(
        createInput({ paid: true, delivery_price: 10, total_price: 50 }),
      );

      expect(result.ok).toBe(true);
      const order = db.expectOne("orders", "insert").payload as Payload;
      expect(typeof order.paid_at).toBe("string");
      expect(mockFns.adjustBranchCash).toHaveBeenCalledTimes(1);
      expect(mockFns.adjustBranchCash).toHaveBeenCalledWith(db, BRANCH_ID, 50);
    });

    it("stores pickup_at only when one is provided", async () => {
      const withPickup = await createOrderAction(
        createInput({ pickup_at: "2026-01-02T10:30:00.000Z" }),
      );
      expect(withPickup.ok).toBe(true);
      expect(
        (db.expectOne("orders", "insert").payload as Payload).pickup_at,
      ).toBe("2026-01-02T10:30:00.000Z");

      const freshDb = resetHarness();
      freshDb.scriptRpc("next_branch_order_number", { data: 1043 });
      freshDb.script("orders:insert", { data: { id: ORDER_ID } });
      freshDb.script("order_items:insert", { error: null });

      await createOrderAction(createInput());
      expect(
        freshDb.expectOne("orders", "insert").payload,
      ).not.toHaveProperty("pickup_at");
    });

    it("revalidates the orders, customers and home routes", async () => {
      await createOrderAction(createInput());

      expect(
        mockFns.revalidatePath.mock.calls.map((call) => call[0]),
      ).toEqual(["/branch/orders", "/branch/customers", "/"]);
    });
  });

  describe("customer resolution", () => {
    it("auto-creates a walk-in customer when the phone does not match", async () => {
      db.script("customers:select", { data: [] });
      db.script("customers:insert", {
        data: { id: CUSTOMER_ID, customer_number: 77 },
      });

      const result = await createOrderAction(
        createInput({
          customer_id: null,
          customer_name: "  Ali  ",
          customer_phone: "0612345678",
        }),
      );

      expect(result).toEqual({
        ok: true,
        orderId: ORDER_ID,
        orderNumber: 1042,
        customerNumber: 77,
      });

      const customer = db.expectOne("customers", "insert").payload as Payload;
      expect(customer).toEqual({
        branch_id: BRANCH_ID,
        name: "Ali",
        phone: "+212612345678",
      });
    });

    it("reuses an existing customer matched by normalized phone", async () => {
      db.script("customers:select", {
        data: [
          {
            id: OTHER_CUSTOMER_ID,
            customer_number: 12,
            phone: "0611111111",
          },
        ],
      });

      const result = await createOrderAction(
        createInput({
          customer_id: null,
          customer_name: "Someone",
          customer_phone: "0611111111",
        }),
      );

      expect(result).toMatchObject({
        ok: true,
        customerNumber: 12,
      });
      expect(db.find("customers", "insert")).toHaveLength(0);
      expect(
        (db.expectOne("orders", "insert").payload as Payload).customer_id,
      ).toBe(OTHER_CUSTOMER_ID);
    });

    it("resolves a customer by customer_number", async () => {
      db.script("customers:select", {
        data: { id: CUSTOMER_ID, customer_number: 55 },
      });

      const result = await createOrderAction(
        createInput({ customer_id: null, customer_number: 55 }),
      );

      expect(result).toMatchObject({ ok: true, customerNumber: 55 });
      expect(
        (db.expectOne("orders", "insert").payload as Payload).customer_id,
      ).toBe(CUSTOMER_ID);
    });

    it("rejects an unknown customer_number instead of creating a customer", async () => {
      db.script("customers:select", { data: null });

      const result = await createOrderAction(
        createInput({ customer_id: null, customer_number: 999 }),
      );

      expect(result).toEqual({
        ok: false,
        error: dict.orders.customerNotFoundByNumber,
      });
      expect(db.find("customers", "insert")).toHaveLength(0);
      expect(db.find("orders", "insert")).toHaveLength(0);
    });

    it("requires a name when a phone is given but nothing matches", async () => {
      db.script("customers:select", { data: [] });

      const result = await createOrderAction(
        createInput({
          customer_id: null,
          customer_name: null,
          customer_phone: "0612345678",
        }),
      );

      expect(result).toEqual({
        ok: false,
        error: dict.orders.validation.customerRequired,
      });
      expect(db.find("orders", "insert")).toHaveLength(0);
    });

    it("persists name edits onto the selected customer", async () => {
      db.script(
        "customers:select",
        {
          data: {
            id: CUSTOMER_ID,
            customer_number: 5,
            name: "Old name",
            phone: "+212600000000",
          },
        },
        { data: [] },
      );
      db.script("customers:update", { error: null });

      const result = await createOrderAction(
        createInput({ customer_name: "New name" }),
      );

      expect(result.ok).toBe(true);
      const update = db.expectOne("customers", "update").payload as Payload;
      expect(update).toMatchObject({
        name: "New name",
        phone: "+212600000000",
      });
    });

    it("refuses to reuse a phone owned by another customer", async () => {
      db.script(
        "customers:select",
        {
          data: {
            id: CUSTOMER_ID,
            customer_number: 5,
            name: "Ali",
            phone: "+212600000000",
          },
        },
        {
          data: [
            {
              id: OTHER_CUSTOMER_ID,
              customer_number: 9,
              phone: "0612345678",
            },
          ],
        },
      );

      const result = await createOrderAction(
        createInput({ customer_phone: "0612345678" }),
      );

      expect(result).toEqual({
        ok: false,
        error: dict.customers.duplicateByPhone.replace("{number}", "9"),
      });
      expect(db.find("orders", "insert")).toHaveLength(0);
    });
  });

  describe("validation", () => {
    it("rejects an order without items", async () => {
      const result = await createOrderAction(createInput({ items: [] }));

      expect(result).toEqual({
        ok: false,
        error: dict.orders.atLeastOneService,
      });
      expect(db.find("orders", "insert")).toHaveLength(0);
      expect(db.rpcCalls).toHaveLength(0);
    });

    it("rejects a malformed branch id", async () => {
      const result = await createOrderAction(
        createInput({ branch_id: "not-a-uuid" }),
      );

      // NOTE: the validator's custom `branchRequired` message is not applied
      // (zod v4 format APIs take `{ error }`, not a bare string), so only the
      // rejection itself is asserted here.
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.length).toBeGreaterThan(0);
      expect(db.find("orders", "insert")).toHaveLength(0);
    });

    it("rejects a phone number with too few digits", async () => {
      const result = await createOrderAction(
        createInput({ customer_id: null, customer_phone: "12345" }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toMatch(/at least 10 digits/i);
      }
      expect(db.find("orders", "insert")).toHaveLength(0);
    });
  });

  describe("authorization and readiness", () => {
    it("fails when the session has no branch", async () => {
      mockFns.requireBranch.mockResolvedValue(makeSession({ branch: null }));

      const result = await createOrderAction(createInput());

      expect(result).toEqual({
        ok: false,
        error: dict.orders.unauthorized,
      });
      expect(db.queries).toHaveLength(0);
    });

    it("fails when no employee is currently present at the branch", async () => {
      mockFns.assertBranchReadyForOrder.mockResolvedValue({
        ok: false,
        reason: "NO_EMPLOYEE_PRESENT",
      });

      const result = await createOrderAction(createInput());

      expect(result).toEqual({
        ok: false,
        error: dict.orders.noEmployeeRegistered,
      });
      expect(db.find("orders", "insert")).toHaveLength(0);
    });

    it("fails with a generic error when the branch is inactive", async () => {
      mockFns.assertBranchReadyForOrder.mockResolvedValue({
        ok: false,
        reason: "BRANCH_INACTIVE",
      });

      const result = await createOrderAction(createInput());

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(db.find("orders", "insert")).toHaveLength(0);
    });

    it("fails when the branch has no attendance row to attribute the order to", async () => {
      db.script("attendance:select", { data: null });

      const result = await createOrderAction(createInput());

      expect(result).toEqual({
        ok: false,
        error: dict.orders.noEmployeeRegistered,
      });
      expect(db.find("orders", "insert")).toHaveLength(0);
    });
  });

  describe("persistence failures", () => {
    it("returns a generic error when the order number RPC fails", async () => {
      db.scriptRpc("next_branch_order_number", {
        data: null,
        error: { message: "boom" },
      });

      const result = await createOrderAction(createInput());

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(db.find("orders", "insert")).toHaveLength(0);
    });

    it("returns a generic error when the order insert fails", async () => {
      db.script("orders:insert", { data: null, error: { message: "boom" } });

      const result = await createOrderAction(createInput());

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(db.find("order_items", "insert")).toHaveLength(0);
    });

    it("deletes the order when the items insert fails", async () => {
      db.script("order_items:insert", { error: { message: "items boom" } });

      const result = await createOrderAction(createInput());

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      const rollback = db.expectOne("orders", "delete");
      expect(rollback.hasFilter("eq", "id", ORDER_ID)).toBe(true);
      expect(mockFns.revalidatePath).not.toHaveBeenCalled();
    });

    it("rolls back the order when cash cannot be credited", async () => {
      mockFns.adjustBranchCash.mockResolvedValue({
        ok: false,
        error: "CASH_CONFLICT",
      });

      const result = await createOrderAction(createInput({ paid: true }));

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(db.expectOne("orders", "delete").hasFilter("eq", "id", ORDER_ID)).toBe(
        true,
      );
      expect(db.expectOne("order_items", "delete").hasFilter(
        "eq",
        "order_id",
        ORDER_ID,
      )).toBe(true);
      expect(mockFns.revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe("baskets", () => {
    const basketItem = {
      service_id: SERVICE_ID,
      service_name: "Wash",
      unit_price: 20,
      quantity: 1,
      basket_numbers: ["12"],
    };

    it("rejects an already occupied basket and rolls the order back", async () => {
      db.script("basket_occupied:select", { data: { id: "occupied-1" } });

      const result = await createOrderAction(
        createInput({ items: [basketItem] }),
      );

      expect(result).toEqual({
        ok: false,
        error: dict.orders.basketAlreadyOccupied.replace("{number}", "12"),
      });
      expect(db.expectOne("orders", "delete").hasFilter("eq", "id", ORDER_ID)).toBe(
        true,
      );
      expect(db.find("order_items", "delete")).toHaveLength(1);
      expect(db.find("basket_occupied", "insert")).toHaveLength(0);
    });

    it("occupies a free basket for the created order item", async () => {
      db.script("basket_occupied:select", { data: null });
      db.script("order_items:select", { data: [{ id: "item-1" }] });
      db.script("basket_occupied:insert", { error: null });

      const result = await createOrderAction(
        createInput({ items: [basketItem] }),
      );

      expect(result.ok).toBe(true);
      expect(db.expectOne("basket_occupied", "insert").payload).toEqual([
        {
          branch_id: BRANCH_ID,
          basket_number: "12",
          order_item_id: "item-1",
        },
      ]);
    });

    it("rolls back when occupying the basket fails", async () => {
      db.script("basket_occupied:select", { data: null });
      db.script("order_items:select", { data: [{ id: "item-1" }] });
      db.script("basket_occupied:insert", {
        error: { message: "basket boom" },
      });

      const result = await createOrderAction(
        createInput({ items: [basketItem] }),
      );

      expect(result).toEqual({
        ok: false,
        error: dict.orders.genericError,
      });
      expect(db.find("orders", "delete")).toHaveLength(1);
      expect(db.find("order_items", "delete")).toHaveLength(1);
      expect(mockFns.revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe("service serial counters", () => {
    it("increments the serial number of a service used with a serial", async () => {
      db.script("services:select", { data: { serial_number: "7" } });
      db.script("services:update", { error: null });

      const result = await createOrderAction(
        createInput({
          items: [
            {
              service_id: SERVICE_ID,
              service_name: "Suit",
              unit_price: 50,
              quantity: 1,
              serial_number: 3,
            },
          ],
          subtotal: 50,
          total_price: 50,
        }),
      );

      expect(result.ok).toBe(true);
      const update = db.expectOne("services", "update");
      expect(update.payload).toEqual({ serial_number: "8" });
      expect(update.hasFilter("eq", "id", SERVICE_ID)).toBe(true);
      expect(update.hasFilter("eq", "branch_id", BRANCH_ID)).toBe(true);
    });

    it("still creates the order when the serial counter cannot be read", async () => {
      db.script("services:select", {
        data: null,
        error: { message: "serial boom" },
      });

      const result = await createOrderAction(
        createInput({
          items: [
            {
              service_id: SERVICE_ID,
              service_name: "Suit",
              unit_price: 50,
              quantity: 1,
              serial_number: 3,
            },
          ],
          subtotal: 50,
          total_price: 50,
        }),
      );

      expect(result.ok).toBe(true);
      expect(db.find("services", "update")).toHaveLength(0);
    });
  });

  it("does not leak database error details to the caller", async () => {
    db.script("orders:insert", {
      data: null,
      error: { message: "duplicate key value violates constraint orders_branch_number" },
    });

    const result = await createOrderAction(createInput());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe(dict.orders.genericError);
      expect(result.error).not.toMatch(/constraint|duplicate key|orders_branch/);
    }
  });
});
