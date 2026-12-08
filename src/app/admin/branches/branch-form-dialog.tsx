"use client";

import { useEffect, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { createBranchAction, updateBranchAction } from "@/actions/branches";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Dict } from "@/lib/i18n/dictionaries";
import {
  branchFormSchema,
  type BranchFormValues,
} from "@/lib/validators/branches";

export type BranchRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  is_deleted: boolean;
  deleted_at: string | null;
  last_login: string | null;
  last_logout: string | null;
  created_at: string;
  updated_at: string;
  cash_balance: number;
  timezone: string | null;
};

export function BranchFormDialog({
  dict,
  branch,
  open,
  onOpenChange,
}: {
  dict: Dict;
  branch: BranchRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const editing = branch !== null;
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const form = useForm<BranchFormValues>({
    resolver: zodResolver(branchFormSchema(dict)),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      password: "",
      id: undefined,
      is_active: true,
    },
  });

  useEffect(() => {
    if (open) {
      form.reset(
        editing
          ? {
              id: branch.id,
              name: branch.name,
              email: branch.email,
              phone: branch.phone ?? "",
              password: "",
              is_active: branch.is_active,
            }
          : {
              name: "",
              email: "",
              phone: "",
              password: "",
              id: undefined,
              is_active: true,
            }
      );
    }
  }, [open, branch, editing, form]);

  function onSubmit(values: BranchFormValues) {
    startTransition(async () => {
      const result = editing
        ? await updateBranchAction(values)
        : await createBranchAction(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(editing ? dict.branches.updatedSuccess : dict.branches.createdSuccess);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? dict.branches.edit : dict.branches.add}
          </DialogTitle>
          <DialogDescription>{dict.branches.description}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="grid gap-4"
          >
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

            {editing ? (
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
            ) : null}

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={pending}
              >
                {dict.branches.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                {editing ? dict.branches.save : dict.branches.create}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}