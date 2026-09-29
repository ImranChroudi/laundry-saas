/** Turn a Moroccan phone into +212XXXXXX form, or null when invalid. */
export function normalizeMoroccanPhone(
  phone: string | null | undefined
): string | null {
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

/**
 * Find the customer whose phone matches a query.
 *
 * Stored phone formats vary (some are prefixed with +212, some with 00/locally
 * formatted digits), so both sides are normalized to +212XXXXXX before
 * comparing. Returns the first match or null.
 */
export function findCustomerMatchByPhone<T extends { phone: string | null }>(
  candidates: T[],
  queryPhone: string | null | undefined
): T | null {
  if (!queryPhone) return null;
  const want = normalizeMoroccanPhone(queryPhone);
  if (!want) return null;
  for (const customer of candidates) {
    if (customer.phone && normalizeMoroccanPhone(customer.phone) === want) {
      return customer;
    }
  }
  return null;
}