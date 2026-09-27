export type NotifyMethod = "whatsapp" | "sms";

export const NOTIFY_BRAND = "مصبة";

const NOTIFY_PREF_PREFIX = "hl_order_notify_pref_";

function prefKey(employeeId: string) {
  return `${NOTIFY_PREF_PREFIX}${employeeId}`;
}

export function readNotifyPref(employeeId: string): NotifyMethod | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(prefKey(employeeId));
  return raw === "whatsapp" || raw === "sms" ? raw : null;
}

export function saveNotifyPref(
  employeeId: string,
  method: NotifyMethod | null
) {
  if (typeof window === "undefined") return;
  if (method) window.localStorage.setItem(prefKey(employeeId), method);
  else window.localStorage.removeItem(prefKey(employeeId));
}

/** Turn a Moroccan phone into +212XXXXXX form, or null when invalid. */
export function normalizeMoroccanPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("00")) digits = `+${digits.slice(2)}`;
  if (digits.startsWith("+")) digits = digits.slice(1);

  let national: string | null = null;
  if (digits.startsWith("212")) {
    national = digits.slice(3);
  } else if (/^0[67]/.test(digits)) {
    national = digits.slice(1);
  } else if (/^[67]/.test(digits)) {
    national = digits;
  }

  if (national && /^[67]\d{8}$/.test(national)) {
    return `+212${national}`;
  }
  return null;
}

function formatDh(amount: number): string {
  try {
    return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(amount);
  } catch {
    return String(amount);
  }
}

export function generateOrderMessage(input: {
  customerName: string | null;
  orderNumber: number;
  totalAmount: number;
  paid: boolean;
}): string {
  const now = new Date();
  const formattedDate = now.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return [
    `${NOTIFY_BRAND} : Votre commande a été ajoutée avec succès ✅`,
    `Date : ${formattedDate}`,
    `Numéro de commande : ${input.orderNumber}`,
    `Montant total : ${formatDh(input.totalAmount)} DH`,
    `Payé : ${input.paid ? "oui" : "non"}`,
  ].join("\n");
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  return `https://wa.me/${phone.replace(/^\+/, "")}?text=${encodeURIComponent(message)}`;
}

export function buildSmsUrl(phone: string, message: string): string {
  return `sms:${phone}?body=${encodeURIComponent(message)}`;
}