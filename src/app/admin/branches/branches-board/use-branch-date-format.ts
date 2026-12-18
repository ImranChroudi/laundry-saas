"use client";

import { useMemo } from "react";

import type { Dict } from "@/lib/i18n/dictionaries";

import type { BranchRow } from "./types";

/**
 * Date formatter bound to the dictionary and the branch timezones.
 *
 * Format in each branch's own timezone. Without an explicit `timeZone`, the
 * server (UTC) and the browser (local) render different strings, which makes
 * React throw a hydration mismatch.
 */
export function useBranchDateFormatter(dict: Dict, branches: BranchRow[]) {
  const dateFmts = useMemo(() => {
    const make = (timeZone: string) =>
      new Intl.DateTimeFormat(dict.branches.dateLocale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone,
      });
    const map = new Map<string, Intl.DateTimeFormat>();
    map.set("UTC", make("UTC"));
    for (const branch of branches) {
      const timeZone = branch.timezone || "UTC";
      if (!map.has(timeZone)) map.set(timeZone, make(timeZone));
    }
    return map;
  }, [branches, dict.branches.dateLocale]);

  function fmtDate(iso: string | null, timeZone?: string | null): string {
    if (!iso) return dict.branches.dash;
    const fmt = dateFmts.get(timeZone || "UTC") ?? dateFmts.get("UTC")!;
    return fmt.format(new Date(iso));
  }

  return fmtDate;
}

export type BranchDateFormatter = ReturnType<typeof useBranchDateFormatter>;
