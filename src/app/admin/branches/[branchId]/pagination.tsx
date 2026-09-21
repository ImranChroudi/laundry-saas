import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Dict } from "@/lib/i18n/dictionaries";

function replacePlaceholders(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (acc, [key, value]) => acc.replace(`{${key}}`, value),
    template
  );
}

export function PaginationControls({
  dict,
  page,
  pageCount,
  disabled,
  onPage,
}: {
  dict: Dict;
  page: number;
  pageCount: number;
  disabled: boolean;
  onPage: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  return (
    <div className="flex items-center justify-between pt-4">
      <p className="text-muted-foreground text-sm">
        {replacePlaceholders(dict.branchDetail.pageOf, {
          current: String(page),
          total: String(pageCount),
        })}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          disabled={page <= 1 || disabled}
          onClick={() => onPage(Math.max(1, page - 1))}
          aria-label={dict.branchDetail.prev}
        >
          <ChevronRight />
        </Button>
        <Button
          variant="outline"
          size="icon"
          disabled={page >= pageCount || disabled}
          onClick={() => onPage(Math.min(pageCount, page + 1))}
          aria-label={dict.branchDetail.next}
        >
          <ChevronLeft />
        </Button>
      </div>
    </div>
  );
}