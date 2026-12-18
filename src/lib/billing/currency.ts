/**
 * Billing currency rules (client-safe, no server imports).
 *
 * Plans are priced in MAD for display, but PayPal Checkout does not support
 * MAD. The server converts the MAD plan price to USD at a fixed documented
 * rate before creating a PayPal order. The stored plan price stays MAD; every
 * payment row records the MAD reference amount, the USD charged amount and
 * the rate used so a payment is always reproducible.
 */

export const BILLING_CURRENCY = "USD" as const;
export const DISPLAY_CURRENCY = "MAD" as const;

/** Fixed conversion rate: 1 USD = 10 MAD (D3). */
export const MAD_PER_USD = 10;

/** Convert a MAD amount to USD, rounded to two decimals. */
export function madToUsd(amountMad: number): number {
  if (!Number.isFinite(amountMad) || amountMad < 0) {
    throw new Error("Invalid MAD amount");
  }
  return Math.round((amountMad / MAD_PER_USD) * 100) / 100;
}

/** PayPal expects a two-decimal string such as "19.90". */
export function toPaypalAmount(amountUsd: number): string {
  return (Math.round(amountUsd * 100) / 100).toFixed(2);
}

/** Compare a PayPal amount string with the expected USD amount in cents. */
export function usdAmountMatches(expectedUsd: number, value: unknown): boolean {
  if (typeof value !== "string") return false;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return false;
  return Math.round(parsed * 100) === Math.round(expectedUsd * 100);
}

/**
 * Add one calendar month in UTC, clamping to the last day of the target month
 * (Jan 31 + 1 month = Feb 28/29) so billing periods stay anchored to the
 * payment day without overflowing into the month after.
 */
export function addBillingMonth(date: Date): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const targetMonth = month + 1;
  const lastDayOfTarget = new Date(
    Date.UTC(year, targetMonth + 1, 0, 23, 59, 59, 999)
  ).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTarget);
  return new Date(
    Date.UTC(
      year,
      targetMonth,
      clampedDay,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds()
    )
  );
}
