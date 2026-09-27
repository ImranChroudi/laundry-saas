"use client";

import { useMemo, useState } from "react";

export function usePagedRows<T>(rows: T[], pageSize: number) {
  const [page, setPage] = useState(1);

  const pageCount = useMemo(
    () => Math.max(1, Math.ceil(rows.length / pageSize)),
    [rows, pageSize]
  );
  const safePage = Math.min(page, pageCount);
  const visible = useMemo(
    () => rows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [rows, safePage, pageSize]
  );

  return { page, setPage, pageCount, safePage, visible };
}