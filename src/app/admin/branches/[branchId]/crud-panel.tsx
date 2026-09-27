import type { ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";
import type { Dict } from "@/lib/i18n/dictionaries";

import { PaginationControls } from "./pagination";

export function CrudPanel({
  dict,
  toolbar,
  children,
  empty,
  emptyState,
  noResults,
  page,
  pageCount,
  onPage,
  disabled = false,
}: {
  dict: Dict;
  toolbar: ReactNode;
  children: ReactNode;
  empty: boolean;
  emptyState: ReactNode;
  noResults?: ReactNode;
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-4 sm:p-6">
        {toolbar}
        <div className="mt-4">
          {empty ? (
            emptyState
          ) : noResults ? (
            noResults
          ) : (
            <>
              {children}
              <PaginationControls
                dict={dict}
                page={page}
                pageCount={pageCount}
                disabled={disabled}
                onPage={onPage}
              />
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}