/**
 * UTC calendar-date helpers (YYYY-MM-DD).
 *
 * The attendance RPCs use the database's `current_date`, and Supabase Postgres
 * defaults to UTC — so queries and guards must compare against UTC dates too,
 * otherwise a cross-midnight window would disagree with the DB.
 */
export function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

export function utcYesterday(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export function branchLocalDate(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return utcToday();
  }
}