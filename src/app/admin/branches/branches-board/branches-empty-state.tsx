import { CheckCircle2 } from "lucide-react";

import type { Dict } from "@/lib/i18n/dictionaries";

/** Shown when the organization has no branch at all. */
export function BranchesEmptyState({ dict }: { dict: Dict }) {
  return (
    <div className="grid place-items-center gap-3 py-12 text-center">
      <CheckCircle2 className="text-muted-foreground size-8" />
      <p className="text-muted-foreground text-sm">
        {dict.branches.noBranches}
      </p>
      <p className="text-muted-foreground text-xs">
        {dict.branches.emptyAdd}
      </p>
    </div>
  );
}
