"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type ServiceCategoryOption = {
  id: string;
  name: string;
};

/** Sentinel values shared with the service form + server actions. */
export const NO_CATEGORY = "none";
export const NEW_CATEGORY = "new";

/**
 * Category picker for the service form.
 *
 * `"new"` is a sentinel: the server resolves/reuses the typed name. Values are
 * never empty strings because Radix Select reserves that for "no selection".
 */
export function ServiceCategorySelect({
  value,
  onChange,
  categories,
  placeholder,
  noneLabel,
  newLabel,
  disabled,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  categories: ServiceCategoryOption[];
  placeholder?: string;
  noneLabel: string;
  newLabel: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <Select
      value={value || NO_CATEGORY}
      onValueChange={onChange}
      disabled={disabled}
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_CATEGORY}>{noneLabel}</SelectItem>
        {categories.map((category) => (
          <SelectItem key={category.id} value={category.id}>
            {category.name}
          </SelectItem>
        ))}
        <SelectSeparator />
        <SelectItem value={NEW_CATEGORY}>{newLabel}</SelectItem>
      </SelectContent>
    </Select>
  );
}
