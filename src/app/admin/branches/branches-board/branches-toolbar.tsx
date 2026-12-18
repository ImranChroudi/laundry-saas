"use client";

import { Search } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { BranchFilter } from "./types";

/** Search box, status filter and "show deleted" switch. */
export function BranchesToolbar({
  dict,
  q,
  onSearch,
  filter,
  onFilterChange,
  showDeleted,
  onShowDeletedChange,
}: {
  dict: Dict;
  q: string;
  onSearch: (value: string) => void;
  filter: BranchFilter;
  onFilterChange: (value: BranchFilter) => void;
  showDeleted: boolean;
  onShowDeletedChange: (value: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div className="relative w-full md:w-72">
        <Search className="text-muted-foreground absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2" />
        <Input
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={dict.branches.searchPlaceholder}
          className="pe-4 ps-9"
          aria-label={dict.branches.searchPlaceholder}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Select
          value={filter}
          onValueChange={(v) => onFilterChange(v as BranchFilter)}
        >
          <SelectTrigger className="w-full sm:w-44" aria-label={dict.branches.status}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{dict.branches.filterAll}</SelectItem>
            <SelectItem value="active">
              {dict.branches.filterActive}
            </SelectItem>
            <SelectItem value="inactive">
              {dict.branches.filterInactive}
            </SelectItem>
          </SelectContent>
        </Select>

        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={showDeleted}
            onCheckedChange={(v) => onShowDeletedChange(v === true)}
          />
          {dict.branches.showDeleted}
        </label>
      </div>
    </div>
  );
}
