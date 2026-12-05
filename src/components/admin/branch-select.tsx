"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type BranchOption = {
  id: string;
  name: string;
};

/**
 * Shared branch picker used by the admin-wide catalog pages
 * (services / employees / expenses / products).
 *
 * With `allLabel` it acts as a toolbar filter (`"all"` = every branch).
 * Without it, it is a required branch field inside the create/edit dialog.
 */
export function BranchSelect({
  value,
  onChange,
  branches,
  allLabel,
  placeholder,
  disabled,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  branches: BranchOption[];
  allLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {allLabel ? <SelectItem value="all">{allLabel}</SelectItem> : null}
        {branches.map((branch) => (
          <SelectItem key={branch.id} value={branch.id}>
            {branch.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
