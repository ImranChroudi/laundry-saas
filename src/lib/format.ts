import type { Dict } from "@/lib/i18n/dictionaries";

export function formatMoney(dict: Dict, amount: number): string {
  try {
    return new Intl.NumberFormat(dict.branches.dateLocale, {
      style: "currency",
      currency: "MAD",
    }).format(amount);
  } catch {
    return `${Number(amount).toFixed(2)} MAD`;
  }
}

/** USD amount charged through PayPal (converted from the MAD plan price). */
export function formatUsd(dict: Dict, amount: number): string {
  try {
    return new Intl.NumberFormat(dict.branches.dateLocale, {
      style: "currency",
      currency: "USD",
    }).format(amount);
  } catch {
    return `${Number(amount).toFixed(2)} USD`;
  }
}

/** Time-of-day for attendance logs; empty string for null ISO values. */
export function formatTime(dict: Dict, iso: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(dict.branches.dateLocale, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * 5-digit zero-padded customer number for display (e.g. 1000 -> "01000").
 * The DB value stays numeric; padding is presentation only.
 */
export function formatCustomerNumber(
  customerNumber: number | null | undefined
): string {
  if (customerNumber == null) return "";
  return String(customerNumber).padStart(5, "0");
}