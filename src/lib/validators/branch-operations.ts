import { z } from "zod";

import type { Dict } from "@/lib/i18n/dictionaries";

// ── Shared UUID ──────────────────────────────────────────────────────────────

const uuid = z.string().uuid();

/** Branch selection is explicit on the admin-wide catalog pages. */
const branchId = (dict: Dict) => z.string().uuid(dict.catalog.branchRequired);

const numberAmount = (dict: Dict) => ({
  error: dict.branchDetail.amountRequired,
});

// ── Expenses ────────────────────────────────────────────────────────────────

export function expenseSchema(dict: Dict) {
  return z.object({
    branch_id: branchId(dict),
    amount: z
      .number(numberAmount(dict))
      .multipleOf(0.01, dict.branchDetail.amountMin)
      .positive(dict.branchDetail.amountMin)
      .max(1_000_000_000, dict.branchDetail.amountMax),
    description: z
      .string()
      .trim()
      .min(1, dict.branchDetail.descriptionRequired)
      .max(200, dict.branchDetail.descriptionMax),
  });
}
export type ExpenseValues = z.infer<ReturnType<typeof expenseSchema>>;

export function expenseIdSchema() {
  return z.object({
    id: uuid,
    branch_id: uuid,
  });
}
export type ExpenseIdValues = z.infer<ReturnType<typeof expenseIdSchema>>;

// ── Products ─────────────────────────────────────────────────────
export function productSchema(dict: Dict) {
  return z.object({
    branch_id: branchId(dict),
    name: z
      .string()
      .trim()
      .min(1, dict.branchDetail.nameRequired)
      .max(120, dict.branchDetail.nameMax),
    price: z
      .number(numberAmount(dict))
      .multipleOf(0.01, dict.branchDetail.amountMin)
      .min(0, dict.branchDetail.amountMin)
      .max(1_000_000_000, dict.branchDetail.amountMax),
    quantity: z
      .number()
      .int(dict.branchDetail.amountMin)
      .min(0, dict.branchDetail.amountMin)
      .max(1_000_000, dict.branchDetail.amountMax),
    photo_url: z.string().url().optional().or(z.literal("")).nullable(),
    show_in_store: z.boolean(),
  });
}
export type ProductValues = z.infer<ReturnType<typeof productSchema>>;

export function productIdSchema() {
  return z.object({ id: uuid, branch_id: uuid });
}
export type ProductIdValues = z.infer<ReturnType<typeof productIdSchema>>;

/** Bulk visibility for the catalogue pages (all filtered rows at once). */
export function catalogVisibilitySchema() {
  return z.object({
    ids: z.array(uuid).min(1).max(1000),
    visible: z.boolean(),
  });
}
export type CatalogVisibilityValues = z.infer<
  ReturnType<typeof catalogVisibilitySchema>
>;

// ── Employees ───────────────────────────────────────────────────────────────

export function employeeSchema(dict: Dict) {
  return z.object({
    branch_id: branchId(dict),
    name: z
      .string()
      .trim()
      .min(1, dict.branchDetail.nameRequired)
      .max(120, dict.branchDetail.nameMax),
    salary: z
      .number(numberAmount(dict))
      .multipleOf(0.01, dict.branchDetail.amountMin)
      .min(0, dict.branchDetail.amountMin)
      .max(1_000_000_000, dict.branchDetail.amountMax),
    is_active: z.boolean(),
  });
}
export type EmployeeValues = z.infer<ReturnType<typeof employeeSchema>>;

export function employeeIdSchema() {
  return z.object({
    id: uuid,
    branch_id: uuid,
  });
}
export type EmployeeIdValues = z.infer<ReturnType<typeof employeeIdSchema>>;

export function setEmployeeActiveSchema() {
  return employeeIdSchema().extend({
    active: z.boolean(),
  });
}

// ── Services ────────────────────────────────────────────────────────────────

export function serviceSchema(dict: Dict) {
  return z.object({
    branch_id: branchId(dict),
    name: z
      .string()
      .trim()
      .min(1, dict.branchDetail.nameRequired)
      .max(120, dict.branchDetail.nameMax),
    price: z
      .number(numberAmount(dict))
      .multipleOf(0.01, dict.branchDetail.amountMin)
      .min(0, dict.branchDetail.amountMin)
      .max(1_000_000_000, dict.branchDetail.amountMax),
    has_serial: z.boolean(),
    serial_number: z
      .string()
      .trim()
      .max(60, dict.branchDetail.noteMax)
      .optional()
      .or(z.literal("")),
    image_url: z.string().url().optional().or(z.literal("")).nullable(),
    show_in_store: z.boolean(),
  });
}
export type ServiceValues = z.infer<ReturnType<typeof serviceSchema>>;

export function serviceIdSchema() {
  return z.object({
    id: uuid,
    branch_id: uuid,
  });
}
export type ServiceIdValues = z.infer<ReturnType<typeof serviceIdSchema>>;

// ── Cash adjustments (Super Admin only) ─────────────────────────────────────

export function adjustCashSchema(dict: Dict) {
  return z.object({
    branch_id: uuid,
    amount: z
      .number(numberAmount(dict))
      .multipleOf(0.01, dict.branchDetail.amountMin)
      .positive(dict.branchDetail.amountMin)
      .max(1_000_000_000, dict.branchDetail.amountMax),
    subtract: z.boolean(),
    note: z
      .string()
      .trim()
      .max(200, dict.branchDetail.noteMax)
      .optional()
      .or(z.literal("")),
  });
}
export type AdjustCashValues = z.infer<ReturnType<typeof adjustCashSchema>>;

// ── Orders ────────────────────────────────────────────────────────────────────

export function orderItemSchema(dict: Dict) {
  return z.object({
    service_id: uuid,
    service_name: z.string().trim().min(1, dict.branchDetail.nameRequired).max(120, dict.branchDetail.nameMax),
    unit_price: z.number(numberAmount(dict)).multipleOf(0.01, dict.branchDetail.amountMin).min(0, dict.branchDetail.amountMin).max(1_000_000_000, dict.branchDetail.amountMax),
    quantity: z.number().positive(dict.branchDetail.amountMin).max(10000, dict.branchDetail.amountMax),
    serial_number: z.number().int().positive().optional(),
    basket_numbers: z.array(z.string().trim().min(1).max(50)).optional(),
  });
}
export type OrderItemValues = z.infer<ReturnType<typeof orderItemSchema>>;

export function orderSchema(dict: Dict) {
  return z.object({
    branch_id: uuid,
    customer_id: uuid.optional().nullable(),
    customer_number: z.number().int().positive().optional().nullable(),
    customer_name: z.string().trim().max(120, dict.branchDetail.nameMax).optional().nullable(),
    customer_phone: z.string().trim().max(30, dict.branchDetail.nameMax).optional().nullable().refine(
      (val) => !val || (val && /^\d{10,}$/.test(val.replace(/\D/g, ""))),
      { message: "Phone number must be at least 10 digits and contain only numbers" }
    ),
    employee_id: uuid.optional().nullable(),
    status: z.enum(["pending", "ready", "completed", "cancelled"]).default("pending"),
    paid: z.boolean().default(false),
    payment_method: z.enum(["cash", "card", "other"]).default("cash"),
    delivery: z.boolean().default(false),
    delivery_price: z.number(numberAmount(dict)).multipleOf(0.01, dict.branchDetail.amountMin).min(0, dict.branchDetail.amountMin).max(1_000_000_000, dict.branchDetail.amountMax).default(0),
    delivery_address: z.string().trim().max(500, dict.branchDetail.noteMax).optional().nullable(),
    // ISO timestamp chosen in the order form (nullable = no scheduled pickup).
    pickup_at: z.string().trim().max(40, dict.branchDetail.noteMax).optional().nullable(),
    items: z.array(orderItemSchema(dict)).min(1, dict.orders.atLeastOneService),
    subtotal: z.number(numberAmount(dict)).multipleOf(0.01, dict.branchDetail.amountMin).min(0, dict.branchDetail.amountMin).max(1_000_000_000, dict.branchDetail.amountMax),
    total_price: z.number(numberAmount(dict)).multipleOf(0.01, dict.branchDetail.amountMin).min(0, dict.branchDetail.amountMin).max(1_000_000_000, dict.branchDetail.amountMax),
  });
}
export type OrderValues = z.infer<ReturnType<typeof orderSchema>>;

export function orderIdSchema() {
  return z.object({
    id: uuid,
    branch_id: uuid,
  });
}
export type OrderIdValues = z.infer<ReturnType<typeof orderIdSchema>>;

export function updateOrderSchema(dict: Dict) {
  return orderSchema(dict).extend({
    id: uuid,
  });
}
export type UpdateOrderValues = z.infer<ReturnType<typeof updateOrderSchema>>;

// ── Order counters (admins; branch-scoped) ───────────────────────────────────
// The backend (increase_order_counter RPC + prevent-decrease trigger) enforces
// the increase-only rule and branch access; the client schema only validates
// basic shape.

export function increaseOrderCounterSchema(dict: Dict) {
  return z.object({
    branch_id: uuid,
    new_value: z
      .number(numberAmount(dict))
      .int()
      .min(0, dict.counters.invalidValue)
      .max(1_000_000_000, dict.branchDetail.amountMax),
  });
}
export type IncreaseOrderCounterValues = z.infer<
  ReturnType<typeof increaseOrderCounterSchema>
>;