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

/**
 * Step 3 (create) / edit: the branch e-mail and, when creating, the password
 * that provisions its Clerk login.
 */
export function BranchAccessFields({
  dict,
  form,
  editing,
}: {
  dict: Dict;
  form: UseFormReturn<BranchFormValues>;
  editing: boolean;
}) {
  return (
    <>
      <FormField
        control={form.control}
        name="email"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{dict.branches.email}</FormLabel>
            <FormControl>
              <Input
                type="email"
                dir="ltr"
                placeholder={dict.branches.emailPlaceholder}
                autoComplete="off"
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {!editing ? (
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{dict.branches.loginPassword}</FormLabel>
              <FormControl>
                <Input
                  type="password"
                  dir="ltr"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  {...field}
                />
              </FormControl>
              <p className="text-muted-foreground text-xs">
                {dict.branches.loginPasswordHint}
              </p>
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}
    </>
  );
}
