"use client";

import type { UseFormReturn } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { BranchFormValues } from "@/lib/validators/branches";

/** Step 1 (create) / general section (edit): who the branch is. */
export function BranchIdentityFields({
  dict,
  form,
}: {
  dict: Dict;
  form: UseFormReturn<BranchFormValues>;
}) {
  return (
    <>
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{dict.branches.name}</FormLabel>
            <FormControl>
              <Input
                placeholder={dict.branches.namePlaceholder}
                autoComplete="off"
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="phone"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{dict.branches.phone}</FormLabel>
            <FormControl>
              <Input
                type="tel"
                dir="ltr"
                placeholder={dict.branches.phonePlaceholder}
                autoComplete="off"
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="address"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{dict.branches.address}</FormLabel>
            <FormControl>
              <Input
                placeholder={dict.branches.addressPlaceholder}
                autoComplete="street-address"
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
