import type { Role } from "@/lib/auth/roles";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { BranchRow } from "../branch-form-dialog/types";

export type { BranchRow } from "../branch-form-dialog/types";

/** Subset of the organization feature state the board needs. */
export type BranchPlanState = {
  planName: string | null;
};

/** Status filter of the branches toolbar. */
export type BranchFilter = "all" | "active" | "inactive";

export type BranchesBoardProps = {
  dict: Dict;
  branches: BranchRow[];
  initialError: string | null;
  userRole: Role;
  state: BranchPlanState;
};

/** Callbacks a row (table row or mobile card) can trigger. */
export type BranchRowHandlers = {
  onOpen: (branch: BranchRow) => void;
  onEdit: (branch: BranchRow) => void;
  onToggle: (branch: BranchRow) => void;
  onDelete: (branch: BranchRow) => void;
  onRestore: (branch: BranchRow) => void;
};
