"use client";

import { Eye, EyeOff, Plus, TriangleAlert } from "lucide-react";

import {
  BranchSelect,
  type BranchOption,
} from "@/components/admin/branch-select";
import { Button } from "@/components/ui/button";
import type { Dict } from "@/lib/i18n/dictionaries";

/** Filters (branch, low stock), bulk visibility and the "add" button. */
export function ProductsToolbar({
  dict,
  branches,
  multiBranch,
  branchFilter,
  onBranchFilterChange,
  lowStockEnabled,
  lowOnly,
  onToggleLowOnly,
  enabledFeatures,
  visibilityPending,
  rowsCount,
  onShowAll,
  onHideAll,
  onAdd,
}: {
  dict: Dict;
  branches?: BranchOption[];
  multiBranch: boolean;
  branchFilter: string;
  onBranchFilterChange: (value: string) => void;
  lowStockEnabled: boolean;
  lowOnly: boolean;
  onToggleLowOnly: () => void;
  enabledFeatures: string[];
  visibilityPending: boolean;
  rowsCount: number;
  onShowAll: () => void;
  onHideAll: () => void;
  onAdd: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      {multiBranch ? (
        <div className="w-full sm:w-52">
          <BranchSelect
            value={branchFilter}
            onChange={onBranchFilterChange}
            branches={branches ?? []}
            allLabel={dict.catalog.allBranches}
            placeholder={dict.catalog.chooseBranch}
          />
        </div>
      ) : (
        <span />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {lowStockEnabled ? (
          <Button
            variant={lowOnly ? "default" : "outline"}
            onClick={onToggleLowOnly}
          >
            <TriangleAlert />
            {dict.branchDetail.lowStockFilter}
          </Button>
        ) : null}

        {enabledFeatures.includes("low_stock_alerts") && (
          <>
            <Button
              variant="outline"
              disabled={visibilityPending || rowsCount === 0}
              onClick={onShowAll}
            >
              <Eye />
              {dict.branchDetail.showAllInStore}
            </Button>
            <Button
              variant="outline"
              disabled={visibilityPending || rowsCount === 0}
              onClick={onHideAll}
            >
              <EyeOff />
              {dict.branchDetail.hideAllInStore}
            </Button>
          </>
        )}

        <Button onClick={onAdd}>
          <Plus />
          {dict.branchDetail.addProduct ?? "Add product"}
        </Button>
      </div>
    </div>
  );
}
