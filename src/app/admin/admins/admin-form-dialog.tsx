"use client";

import { useEffect, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { toast } from "sonner";

import { createAdminAction, updateAdminAction } from "@/actions/admins-management";
import type { AdminRow } from "@/actions/admins-management";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { Dict } from "@/lib/i18n/dictionaries";
import { ROLE, ALL_ADMIN_PERMISSIONS } from "@/lib/auth/roles";
import type { AdminPermissionKey } from "@/lib/auth/roles";
import {
  createAdminSchema,
  updateAdminSchema,
} from "@/lib/validators/admins-management";

export type BranchOption = { id: string; name: string };

export type AdminFormValues = {
  id?: string;
  role: "admin" | "super_admin" | "accountant";
  full_name: string;
  phone?: string;
  is_active?: boolean;
  permissions: AdminPermissionKey[];
  branch_ids: string[];
};

function isPermissionKey(value: string): value is AdminPermissionKey {
  return (ALL_ADMIN_PERMISSIONS as readonly string[]).includes(value);
}

const ADMIN_PERMISSIONS: AdminPermissionKey[] = [...ALL_ADMIN_PERMISSIONS];

const PERMISSION_GROUPS: [string, AdminPermissionKey[]][] = (() => {
  const groups = new Map<string, AdminPermissionKey[]>();
  for (const key of ADMIN_PERMISSIONS) {
    const mod = key.split(".")[0];
    const list = groups.get(mod) ?? [];
    list.push(key);
    groups.set(mod, list);
  }
  return [...groups.entries()];
})();

export function AdminFormDialog({
  dict,
  admin,
  branches,
  open,
  onOpenChange,
}: {
  dict: Dict;
  admin: AdminRow | null;
  branches: BranchOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const editing = admin !== null;
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const form = useForm<AdminFormValues>({
    resolver: zodResolver(
      editing ? updateAdminSchema(dict) : createAdminSchema(dict)
    ) as unknown as Resolver<AdminFormValues>,
    defaultValues: {
      role: "admin",
      full_name: "",
      phone: "",
      permissions: [],
      branch_ids: [],
      id: undefined,
      is_active: true,
    },
  });

  const selectedRole = useWatch({ control: form.control, name: "role" });
  const selectedBranchIds =
    useWatch({ control: form.control, name: "branch_ids" }) ?? [];

  useEffect(() => {
    if (open) {
      const values: AdminFormValues = editing
        ? {
            id: admin.id,
            full_name: admin.full_name,
            phone: admin.phone ?? "",
            role:
              admin.role === ROLE.SUPER_ADMIN
                ? ROLE.SUPER_ADMIN
                : ROLE.ADMIN,
            is_active: admin.is_active,
            permissions: admin.permissions.filter(isPermissionKey),
            branch_ids: admin.branch_ids,
          }
        : {
            role: "admin",
            full_name: "",
            phone: "",
            permissions: [],
            branch_ids: [],
            id: undefined,
            is_active: true,
          };
      form.reset(values);
    }
  }, [open, admin, editing, form]);

  function onSubmit(values: AdminFormValues) {
    startTransition(async () => {
      const result = editing
        ? await updateAdminAction({
            id: admin.id,
            full_name: values.full_name,
            phone: values.phone ?? "",
            role: values.role,
            permissions: values.permissions,
            branch_ids: values.branch_ids,
            is_active: values.is_active ?? true,
          })
        : await createAdminAction(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(editing ? dict.adminManagement.updatedSuccess : dict.adminManagement.createdSuccess);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editing ? dict.adminManagement.editAdmin : dict.adminManagement.addAdmin}
          </DialogTitle>
          <DialogDescription>{dict.adminManagement.description}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="grid gap-4"
          >
            {editing ? (
              <div className="space-y-2">
                <FormLabel>{dict.adminManagement.email}</FormLabel>
                <Input value={admin.email} dir="ltr" disabled autoComplete="off" />
              </div>
            ) : null}

            <FormField
              control={form.control}
              name="full_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.adminManagement.name}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={dict.adminManagement.namePlaceholder}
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
                  <FormLabel>{dict.adminManagement.phone}</FormLabel>
                  <FormControl>
                    <Input
                      type="tel"
                      dir="ltr"
                      placeholder={dict.adminManagement.phonePlaceholder}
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
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.adminManagement.role}</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={(v) => {
                      const next = v as "admin" | "super_admin";
                      field.onChange(next);
                      if (next === ROLE.SUPER_ADMIN) {
                        form.setValue("branch_ids", [], { shouldValidate: true });
                      }
                    }}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value={ROLE.ADMIN}>{dict.adminManagement.adminLabel}</SelectItem>
                      <SelectItem value={ROLE.SUPER_ADMIN}>
                        {dict.adminManagement.superAdminLabel}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="branch_ids"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between gap-2">
                    <FormLabel>{dict.adminManagement.branches}</FormLabel>
                    {selectedRole !== ROLE.SUPER_ADMIN ? (
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            field.onChange(branches.map((branch) => branch.id))
                          }
                        >
                          {dict.adminManagement.selectAll}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => field.onChange([])}
                        >
                          {dict.adminManagement.clearAll}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  {selectedRole === ROLE.SUPER_ADMIN ? (
                    <p className="text-muted-foreground text-sm">
                      {dict.adminManagement.globalScope}
                    </p>
                  ) : (
                    <>
                      <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border p-3">
                        {branches.length === 0 ? (
                          <p className="text-muted-foreground text-sm">
                            {dict.adminManagement.noScope}
                          </p>
                        ) : (
                          branches.map((branch) => (
                            <label
                              key={branch.id}
                              className="flex items-center gap-2 text-sm"
                            >
                              <Checkbox
                                checked={field.value.includes(branch.id)}
                                onCheckedChange={(v) =>
                                  field.onChange(
                                    v
                                      ? [...field.value, branch.id]
                                      : field.value.filter((id) => id !== branch.id)
                                  )
                                }
                                aria-label={branch.name}
                              />
                              {branch.name}
                            </label>
                          ))
                        )}
                      </div>
                      <p className="text-muted-foreground text-xs">
                        {dict.adminManagement.branchScopeHelp}
                      </p>
                      {selectedBranchIds.length === 0 ? (
                        <p className="text-destructive text-xs">
                          {dict.adminManagement.noScope}
                        </p>
                      ) : null}
                    </>
                  )}
                </FormItem>
              )}
            />

            {editing ? (
              <FormField
                control={form.control}
                name="is_active"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                    <div className="space-y-0.5">
                      <FormLabel className="text-sm font-medium">
                        {dict.adminManagement.status}
                      </FormLabel>
                      <p className="text-muted-foreground text-xs">
                        {dict.adminManagement.active}
                      </p>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value ?? true}
                        onCheckedChange={field.onChange}
                        aria-label={dict.adminManagement.active}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            ) : null}

            <FormField
              control={form.control}
              name="permissions"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between gap-2">
                    <FormLabel>{dict.adminManagement.permissions}</FormLabel>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => field.onChange(ADMIN_PERMISSIONS)}
                      >
                        {dict.adminManagement.selectAll}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => field.onChange([])}
                      >
                        {dict.adminManagement.clearAll}
                      </Button>
                    </div>
                  </div>
                  <div className="max-h-72 space-y-3 overflow-y-auto rounded-lg border p-3">
                    {PERMISSION_GROUPS.map(([mod, keys]) => (
                      <div key={mod} className="space-y-1">
                        <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                          {mod}
                        </p>
                        {keys.map((key) => (
                          <label
                            key={key}
                            className="flex items-center gap-2 text-sm"
                          >
                            <Checkbox
                              checked={field.value.includes(key)}
                              onCheckedChange={(v) =>
                                field.onChange(
                                  v
                                    ? [...field.value, key]
                                    : field.value.filter((k) => k !== key)
                                )
                              }
                              aria-label={dict.adminManagement.permissionStrings[key]}
                            />
                            {dict.adminManagement.permissionStrings[key]}
                          </label>
                        ))}
                      </div>
                    ))}
                  </div>
                </FormItem>
              )}
            />

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={pending}
              >
                {dict.branches.cancel}
              </Button>
              <Button
                type="submit"
                disabled={
                  pending ||
                  (selectedRole === ROLE.ADMIN && selectedBranchIds.length === 0)
                }
              >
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