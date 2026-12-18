import { vi } from "vitest";

import { dictionaries } from "@/lib/i18n/dictionaries";

import { FakeDb } from "./fake-supabase";

/** Deterministic identifiers (valid UUIDs for the request schemas). */
export const BRANCH_ID = "11111111-1111-4111-8111-111111111111";
export const ORGANIZATION_ID = "22222222-2222-4222-8222-222222222222";
export const USER_ID = "33333333-3333-4333-8333-333333333333";
export const EMPLOYEE_ID = "44444444-4444-4444-8444-444444444444";
export const CUSTOMER_ID = "55555555-5555-4555-8555-555555555555";
export const OTHER_CUSTOMER_ID = "66666666-6666-4666-8666-666666666666";
export const ORDER_ID = "77777777-7777-4777-8777-777777777777";
export const SERVICE_ID = "88888888-8888-4888-8888-888888888888";

export const dict = dictionaries.ar;

/**
 * Mock functions installed into the SUT's imports by each test file's
 * `vi.mock(...)` factories. Factories import this module lazily so they can
 * reference the same instances the tests assert on.
 */
export const mockFns = {
  requireBranch: vi.fn(),
  assertBranchReadyForOrder: vi.fn(),
  adjustBranchCash: vi.fn(),
  getSupabase: vi.fn(),
  createServiceClient: vi.fn(),
  revalidatePath: vi.fn(),
  requireAdmin: vi.fn(),
  requireSuperAdmin: vi.fn(),
};

export type BranchSessionFixture = {
  user: { id: string; email?: string | null };
  profile: {
    id: string;
    role: string;
    full_name: string;
    organization_id: string;
  };
  branch: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    cash_balance: number;
    is_active: boolean;
    timezone: string | null;
  } | null;
  employees: Array<{
    id: string;
    matricule: string;
    name: string;
    is_active: boolean;
  }>;
};

/** A signed-in branch employee assigned to `BRANCH_ID`. */
export function makeSession(
  overrides: Partial<BranchSessionFixture> = {},
): BranchSessionFixture {
  return {
    user: { id: USER_ID, email: "employee@example.com" },
    profile: {
      id: USER_ID,
      role: "branch_employee",
      full_name: "Branch Employee",
      organization_id: ORGANIZATION_ID,
    },
    branch: {
      id: BRANCH_ID,
      name: "Main branch",
      email: "branch@example.com",
      phone: null,
      cash_balance: 0,
      is_active: true,
      timezone: "Africa/Casablanca",
    },
    employees: [
      {
        id: EMPLOYEE_ID,
        matricule: "EMP-1",
        name: "Present Employee",
        is_active: true,
      },
    ],
    ...overrides,
  };
}

/**
 * Reset every mock, return a fresh FakeDb, and wire the defaults for a valid
 * authenticated request: an open attendance row (so an employee is "present")
 * and a branch that is ready to accept orders.
 */
export function resetHarness(): FakeDb {
  vi.resetAllMocks();

  const db = new FakeDb();
  mockFns.getSupabase.mockResolvedValue(db);
  mockFns.createServiceClient.mockReturnValue(db);
  mockFns.requireBranch.mockResolvedValue(makeSession());
  mockFns.assertBranchReadyForOrder.mockResolvedValue({ ok: true });
  mockFns.adjustBranchCash.mockResolvedValue({ ok: true, cash_balance: 0 });

  // `getBranchScope` resolves the employee currently checked in at the branch.
  db.script("attendance:select", { data: { employee_id: EMPLOYEE_ID } });

  return db;
}
