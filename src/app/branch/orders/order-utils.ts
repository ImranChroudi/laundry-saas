import type { Dict } from "@/lib/i18n/dictionaries";

/** Badge colours per order status (shared by the list card and the details dialog). */
export const STATUS_VARIANTS: Record<
  string,
  "success" | "info" | "warning" | "destructive" | "outline"
> = {
  pending: "warning",
  ready: "info",
  completed: "success",
  cancelled: "destructive",
};

/** Coloured stripe shown on the start edge of an order card. */
export const STATUS_STRIPES: Record<string, string> = {
  pending: "bg-warning",
  ready: "bg-info",
  completed: "bg-success",
  cancelled: "bg-destructive",
};

export function orderIsFinished(status: string) {
  return status === "completed" || status === "cancelled";
}

export function regularizePhone(phone: string): string {
  return phone.replace(/\s+/g, "").replace(/^\+/, "");
}

export function mapsUrl(lat: number | null, lng: number | null): string | null {
  if (lat == null || lng == null) return null;
  return `https://maps.google.com/?q=${lat},${lng}`;
}

export function formatDateTime(dict: Dict, iso: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(dict.branches.dateLocale || "ar-MA", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Informational storage fee: +10 DH for every extra 10-day period past day 30. */
export function storageWarningAmount(days: number): number {
  if (days <= 30) return 0;
  const additionalPeriods = Math.ceil((days - 30) / 10);
  return additionalPeriods * 10;
}
