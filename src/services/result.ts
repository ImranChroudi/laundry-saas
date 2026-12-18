import type { PostgrestError } from "@supabase/supabase-js";

/**
 * Rows plus the PostgREST error, if any.
 *
 * Pages that render a section independently (a failed query must degrade to an
 * empty panel, not a 500) need to know whether the read failed, so these
 * services return the error instead of throwing. Callers that cannot render a
 * partial page use the throwing variants instead.
 */
export type QueryResult<T> = {
  rows: T[];
  error: PostgrestError | null;
};
