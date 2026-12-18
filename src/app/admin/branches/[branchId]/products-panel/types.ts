import type { BranchOption } from "@/components/admin/branch-select";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { ProductRow } from "../types";

export type ProductsPanelProps = {
  dict: Dict;
  branchId?: string;
  products: ProductRow[];
  branches?: BranchOption[];
  lowStockEnabled?: boolean;
  enabledFeatures?: string[];
};
