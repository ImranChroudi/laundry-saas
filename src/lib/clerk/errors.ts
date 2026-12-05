/**
 * Narrow helpers for Clerk Backend API errors.
 *
 * `@clerk/backend` throws `ClerkAPIResponseError` with an `errors` array whose
 * entries look like `{ code, message, longMessage }`. We only need the `code`
 * to translate a few common cases (password policy, duplicate e-mail) into the
 * app's localized messages, so duck-typing keeps this independent of Clerk's
 * error class exports.
 */
type ClerkApiErrorLike = {
  code?: unknown;
  message?: unknown;
  longMessage?: unknown;
};

function clerkErrors(error: unknown): ClerkApiErrorLike[] {
  if (!error || typeof error !== "object") return [];
  const errors = (error as { errors?: unknown }).errors;
  if (!Array.isArray(errors)) return [];
  return errors.filter(
    (entry): entry is ClerkApiErrorLike =>
      !!entry && typeof entry === "object"
  );
}

/** All Clerk error codes attached to a failed request. */
export function clerkErrorCodes(error: unknown): string[] {
  return clerkErrors(error)
    .map((entry) => entry.code)
    .filter((code): code is string => typeof code === "string");
}

/** First human-readable message attached to a failed request. */
export function clerkErrorMessage(error: unknown): string {
  for (const entry of clerkErrors(error)) {
    if (typeof entry.longMessage === "string" && entry.longMessage) {
      return entry.longMessage;
    }
    if (typeof entry.message === "string" && entry.message) {
      return entry.message;
    }
  }
  return error instanceof Error ? error.message : String(error);
}

/** Clerk rejected the password for policy reasons (length, breach, strength…). */
export function isClerkPasswordPolicyError(error: unknown): boolean {
  const codes = clerkErrorCodes(error);
  if (codes.length > 0) {
    return codes.some((code) => code.startsWith("form_password_"));
  }
  // Older Clerk versions only return a message.
  return /password/i.test(clerkErrorMessage(error));
}

/** The e-mail address is already used by another Clerk user. */
export function isClerkEmailTakenError(error: unknown): boolean {
  const codes = clerkErrorCodes(error);
  if (codes.length > 0) {
    return codes.some(
      (code) =>
        code === "form_identifier_exists" ||
        code === "form_identifier_already_exists" ||
        code === "user_already_exists"
    );
  }
  return /already|exists|taken/i.test(clerkErrorMessage(error));
}
