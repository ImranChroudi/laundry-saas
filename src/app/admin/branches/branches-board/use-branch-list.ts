"use client";

import { useMemo, useState } from "react";

import { PAGE_SIZE } from "./constants";
import type { BranchFilter, BranchRow } from "./types";

/**
 * Search / status filter / soft-delete visibility and the pagination that goes
 * with them. Filtering happens on the rows the page handed us.
 */
export function useBranchList(branches: BranchRow[]) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<BranchFilter>("all");
  const [showDeleted, setShowDeleted] = useState(false);
  const [page, setPage] = useState(1);

  const rows = useMemo(() => {
    let out = branches;
    if (!showDeleted) out = out.filter((b) => !b.is_deleted);
    if (filter === "active") out = out.filter((b) => b.is_active);
    else if (filter === "inactive") out = out.filter((b) => !b.is_active);
    const needle = q.trim().toLowerCase();
    if (needle) out = out.filter((b) => b.name.toLowerCase().includes(needle));
    return out;
  }, [branches, q, filter, showDeleted]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return {
    q,
    setQ,
    filter,
    setFilter,
    showDeleted,
    setShowDeleted,
    page,
    setPage,
    pageCount,
    safePage,
    visible,
  };
}
