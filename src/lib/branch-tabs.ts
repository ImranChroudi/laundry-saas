/**
 * Tabs shown on a branch detail page.
 *
 * The admin sidebar renders these as contextual sub-links while a branch is
 * open, and the branch page resolves `?tab=<key>` from the same list. Keep this
 * module client-safe (no server imports).
 */
export const BRANCH_TAB_KEYS = [
  "cash",
  "expenses",
  "products",
  "productSales",
  "employees",
  "services",
  "orders",
  "counter",
  "attendance",
] as const;

export type BranchTabKey = (typeof BRANCH_TAB_KEYS)[number];

export const DEFAULT_BRANCH_TAB: BranchTabKey = "cash";

const BRANCH_TAB_SET: ReadonlySet<string> = new Set(BRANCH_TAB_KEYS);

export function isBranchTabKey(value: unknown): value is BranchTabKey {
  return typeof value === "string" && BRANCH_TAB_SET.has(value);
}
