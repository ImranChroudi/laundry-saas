"use client";

import type { UseFormReturn } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { BranchFormValues } from "@/lib/validators/branches";

/** Edit only: activate or deactivate the branch from the form. */
export function BranchActiveField({
  dict,
  form,
}: {
  dict: Dict;
  form: UseFormReturn<BranchFormValues>;
}) {
  return (
    <FormField
      control={form.control}
      name="is_active"
      render={({ field }) => (
        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
          <div className="space-y-0.5">
            <FormLabel className="text-sm font-medium">
              {dict.branches.activeLabel}
            </FormLabel>
          </div>
          <FormControl>
            <Switch
              checked={field.value}
              onCheckedChange={field.onChange}
              aria-label={dict.branches.activeLabel}
            />
          </FormControl>
        </FormItem>
      )}
    />
  );
}
