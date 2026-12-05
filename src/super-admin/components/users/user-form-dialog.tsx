"use client";

import { useEffect, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { toast } from "sonner";

import { createUserAction, updateUserAction, type UserRow } from "@/super-admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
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
import { cn } from "cn";
import type { Dict } from "@/lib/i18n/dictionaries";
import {
  createUserSchema,
  updateUserSchema,
  type ManagedRole,
} from "@/lib/validators/users";

export type BranchOption = { id: string; name: string; is_active: boolean };

type FormValues = {
  id?: string;
  fullName: string;
  email?: string;
  password?: string;
  role: ManagedRole;
  branchIds: string[];
  isActive: boolean;
};

export function UserFormDialog({
  dict,
  user,
  branches,
  open,
  onOpenChange,
}: {
  dict: Dict;
  user: UserRow | null;
  branches: BranchOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const editing = user !== null;
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const form = useForm<FormValues>({
    resolver: (editing
      ? zodResolver(updateUserSchema(dict))
      : zodResolver(createUserSchema(dict))
    ) as unknown as Resolver<FormValues>,
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      role: "admin",
      branchIds: [],
      isActive: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    form.reset(
      editing
        ? {
            id: user.id,
            fullName: user.full_name,
            role: user.role as ManagedRole,
            branchIds: user.branch_ids,
            isActive: user.is_active,
          }
        : {
            fullName: "",
            email: "",
            password: "",
            role: "admin",
            branchIds: [],
            isActive: true,
          }
    );
  }, [open, user, editing, form]);

  function onSubmit(values: FormValues) {
    startTransition(async () => {
      const result = editing
        ? await updateUserAction({
            id: values.id ?? user.id,
            fullName: values.fullName,
            role: values.role,
            branchIds: values.branchIds,
            isActive: values.isActive,
          })
        : await createUserAction({
            fullName: values.fullName,
            email: values.email ?? "",
            password: values.password ?? "",
            role: values.role,
            branchIds: values.branchIds,
          });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        editing ? dict.userManagement.updatedSuccess : dict.userManagement.createdSuccess
      );
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editing ? dict.userManagement.editUser : dict.userManagement.addUser}
          </DialogTitle>
          <DialogDescription>
            {dict.userManagement.description}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="grid gap-4"
          >
            <FormField
              control={form.control}
              name="fullName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.userManagement.name}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={dict.userManagement.namePlaceholder}
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {editing ? null : (
              <>
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{dict.userManagement.email}</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          dir="ltr"
                          placeholder="name@company.com"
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
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{dict.userManagement.password}</FormLabel>
                      <FormControl>
                        <Input
                          type="password"
                          dir="ltr"
                          placeholder={dict.userManagement.passwordPlaceholder}
                          autoComplete="new-password"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}

            {editing ? (
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="isActive"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                      <FormLabel>{dict.userManagement.status}</FormLabel>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          aria-label={dict.userManagement.active}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                  {dict.userManagement.registeredAt}:{" "}
                  {user?.created_at ? user.created_at.split("T")[0] : "—"}
                </div>
              </div>
            ) : null}

            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.userManagement.role}</FormLabel>
                  <FormControl>
                    <div
                      className="grid grid-cols-2 gap-2"
                      role="radiogroup"
                      aria-label={dict.userManagement.role}
                    >
                      {(["admin", "accountant"] as const).map((value) => {
                        const selected = field.value === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => field.onChange(value)}
                            className={cn(
                              "flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors",
                              selected
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:bg-muted/60"
                            )}
                          >
                            {selected ? <Check className="size-4" /> : null}
                            {value === "admin"
                              ? dict.userManagement.adminLabel
                              : dict.userManagement.accountantLabel}
                          </button>
                        );
                      })}
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="branchIds"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.userManagement.assignedBranches}</FormLabel>
                  <FormControl>
                    {branches.length === 0 ? (
                      <p className="text-muted-foreground rounded-lg border p-3 text-sm">
                        {dict.branches.noBranches}
                      </p>
                    ) : (
                      <div className="grid max-h-44 gap-1 overflow-y-auto rounded-lg border p-2.5">
                        {branches.map((branch) => {
                          const checked = field.value.includes(branch.id);
                          return (
                            <button
                              key={branch.id}
                              type="button"
                              onClick={() =>
                                field.onChange(
                                  checked
                                    ? field.value.filter((id) => id !== branch.id)
                                    : [...field.value, branch.id]
                                )
                              }
                              className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted/60"
                            >
                              <Checkbox checked={checked} className="pointer-events-none" />
                              <span className="min-w-0 flex-1 truncate">
                                {branch.name}
                              </span>
                              {branch.is_active ? null : (
                                <span className="text-muted-foreground text-xs">
                                  {dict.userManagement.inactive}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <p className="text-muted-foreground text-xs">
              {dict.userManagement.branchScopeHelp}
            </p>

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