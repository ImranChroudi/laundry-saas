/**
 * PostgREST errors are plain objects with `message`/`code`/`details`/`hint`.
 * Next's dev logger prints them as `{}` (the fields are not serialized the way
 * it expects), so always log a formatted string instead of the raw object.
 */
export function formatSupabaseError(error: unknown): string {
  if (!error) return "unknown error";

  const e = error as {
    message?: string;
    code?: string;
    details?: string | null;
    hint?: string | null;
  };

  const parts: string[] = [];
  if (e.message) parts.push(e.message);
  if (e.code) parts.push(`code=${e.code}`);
  if (e.details) parts.push(`details=${e.details}`);
  if (e.hint) parts.push(`hint=${e.hint}`);

  return parts.length > 0 ? parts.join(" | ") : String(error);
}
