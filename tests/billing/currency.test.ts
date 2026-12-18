import { describe, expect, it } from "vitest";

import {
  MAD_PER_USD,
  addBillingMonth,
  madToUsd,
  toPaypalAmount,
  usdAmountMatches,
} from "@/lib/billing/currency";

describe("billing currency", () => {
  it("uses the fixed documented rate", () => {
    expect(MAD_PER_USD).toBe(10);
  });

  it("converts plan prices from MAD to USD rounded to 2 decimals", () => {
    expect(madToUsd(199)).toBe(19.9);
    expect(madToUsd(399)).toBe(39.9);
    expect(madToUsd(699)).toBe(69.9);
    expect(madToUsd(1)).toBe(0.1);
    expect(madToUsd(15)).toBe(1.5);
  });

  it("rejects invalid MAD amounts", () => {
    expect(() => madToUsd(-1)).toThrow();
    expect(() => madToUsd(Number.NaN)).toThrow();
  });

  it("formats the PayPal amount with two decimals", () => {
    expect(toPaypalAmount(19.9)).toBe("19.90");
    expect(toPaypalAmount(69.9)).toBe("69.90");
    expect(toPaypalAmount(0.1)).toBe("0.10");
  });

  it("compares PayPal amount strings in cents", () => {
    expect(usdAmountMatches(19.9, "19.90")).toBe(true);
    expect(usdAmountMatches(19.9, "19.9")).toBe(true);
    expect(usdAmountMatches(19.9, "19.91")).toBe(false);
    expect(usdAmountMatches(19.9, 19.9)).toBe(false);
    expect(usdAmountMatches(19.9, "not-a-number")).toBe(false);
  });

  it("adds a calendar month and clamps to the end of shorter months", () => {
    expect(addBillingMonth(new Date("2026-01-15T10:00:00.000Z")).toISOString()).toBe(
      "2026-02-15T10:00:00.000Z"
    );
    // Jan 31 + 1 month -> Feb 28 (2026 is not a leap year).
    expect(addBillingMonth(new Date("2026-01-31T10:00:00.000Z")).toISOString()).toBe(
      "2026-02-28T10:00:00.000Z"
    );
    // Dec 31 + 1 month -> Jan 31 of next year.
    expect(addBillingMonth(new Date("2026-12-31T23:59:59.000Z")).toISOString()).toBe(
      "2027-01-31T23:59:59.000Z"
    );
    // Leap year: Jan 31 2028 -> Feb 29 2028.
    expect(addBillingMonth(new Date("2028-01-31T00:00:00.000Z")).toISOString()).toBe(
      "2028-02-29T00:00:00.000Z"
    );
  });
});
