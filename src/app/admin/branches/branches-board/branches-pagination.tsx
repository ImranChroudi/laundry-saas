import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Dict } from "@/lib/i18n/dictionaries";

import { replacePlaceholders } from "./utils";

/** Previous / next controls shown under the list when there is more than a page. */
export function BranchesPagination({
  dict,
  safePage,
  pageCount,
  pending,
  onPrev,
  onNext,
}: {
  dict: Dict;
  safePage: number;
  pageCount: number;
  pending: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  if (pageCount <= 1) return null;

  return (
    <div className="flex items-center justify-between pt-4">
      <p className="text-muted-foreground text-sm">
        {replacePlaceholders(dict.branches.pageOf, {
          current: String(safePage),
          total: String(pageCount),
        })}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          disabled={safePage <= 1 || pending}
          onClick={onPrev}
          aria-label={dict.branches.prev}
        >
          <ChevronRight />
        </Button>
        <Button
          variant="outline"
          size="icon"
          disabled={safePage >= pageCount || pending}
          onClick={onNext}
          aria-label={dict.branches.next}
        >
          <ChevronLeft />
        </Button>
      </div>
    </div>
  );
}
