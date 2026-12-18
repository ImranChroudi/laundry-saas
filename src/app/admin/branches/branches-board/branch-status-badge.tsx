import { Badge } from "@/components/ui/badge";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { BranchRow } from "./types";

/** Deleted / active / inactive pill of a branch row. */
export function BranchStatusBadge({
  dict,
  branch,
}: {
  dict: Dict;
  branch: BranchRow;
}) {
  if (branch.is_deleted) {
    return <Badge variant="destructive">{dict.branches.deleted}</Badge>;
  }
  return branch.is_active ? (
    <Badge variant="default">{dict.branches.active}</Badge>
  ) : (
    <Badge variant="secondary">{dict.branches.inactive}</Badge>
  );
}
