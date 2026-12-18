import { describe, expect, it } from "vitest";

import { dictionaries } from "@/lib/i18n/dictionaries";
import {
  reorderServiceCategoriesSchema,
  serviceCategorySchema,
  serviceSchema,
  serviceUpdateSchema,
} from "@/lib/validators/branch-operations";

const dict = dictionaries.ar;
const BRANCH_ID = "11111111-1111-4111-8111-111111111111";
const CATEGORY_ID = "22222222-2222-4222-8222-222222222222";
const SERVICE_ID = "33333333-3333-4333-8333-333333333333";

function serviceInput(overrides: Record<string, unknown> = {}) {
  return {
    branch_id: BRANCH_ID,
    name: "غسيل سريع",
    price: 25,
    has_serial: false,
    serial_number: "",
    image_url: "",
    show_in_store: true,
    category_id: "none",
    category_name: "",
    ...overrides,
  };
}

describe("serviceSchema category rules", () => {
  it("accepts an uncategorised service", () => {
    expect(serviceSchema(dict).safeParse(serviceInput()).success).toBe(true);
  });

  it("accepts an existing category id", () => {
    const result = serviceSchema(dict).safeParse(
      serviceInput({ category_id: CATEGORY_ID })
    );
    expect(result.success).toBe(true);
  });

  it("accepts a new category with a name", () => {
    const result = serviceSchema(dict).safeParse(
      serviceInput({ category_id: "new", category_name: "  كوي  " })
    );
    expect(result.success).toBe(true);
  });

  it("rejects a new category without a name, in the user's language", () => {
    const result = serviceSchema(dict).safeParse(
      serviceInput({ category_id: "new", category_name: "   " })
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues[0]?.path).toEqual(["category_name"]);
    expect(result.error.issues[0]?.message).toBe(
      dict.branchDetail.categoryRequired
    );
  });

  it("rejects a malformed category id", () => {
    const result = serviceSchema(dict).safeParse(
      serviceInput({ category_id: "not-a-uuid" })
    );
    expect(result.success).toBe(false);
  });

  it("keeps the same rules on update", () => {
    const result = serviceUpdateSchema(dict).safeParse(
      serviceInput({ id: SERVICE_ID, category_id: "new", category_name: "" })
    );
    expect(result.success).toBe(false);
  });
});

describe("serviceCategorySchema", () => {
  it("requires a branch and a name", () => {
    expect(serviceCategorySchema(dict).safeParse({}).success).toBe(false);
    expect(
      serviceCategorySchema(dict).safeParse({
        branch_id: BRANCH_ID,
        name: "كوي",
      }).success
    ).toBe(true);
  });

  it("trims the name", () => {
    const result = serviceCategorySchema(dict).safeParse({
      branch_id: BRANCH_ID,
      name: "  كوي  ",
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.name).toBe("كوي");
  });

  it("rejects an empty name", () => {
    const result = serviceCategorySchema(dict).safeParse({
      branch_id: BRANCH_ID,
      name: "   ",
    });
    expect(result.success).toBe(false);
  });
});

describe("reorderServiceCategoriesSchema", () => {
  it("accepts a non-empty id list", () => {
    expect(
      reorderServiceCategoriesSchema(dict).safeParse({
        branch_id: BRANCH_ID,
        ids: [CATEGORY_ID],
      }).success
    ).toBe(true);
  });

  it("rejects an empty id list", () => {
    expect(
      reorderServiceCategoriesSchema(dict).safeParse({
        branch_id: BRANCH_ID,
        ids: [],
      }).success
    ).toBe(false);
  });
});
