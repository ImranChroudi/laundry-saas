"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Pencil, Plus, Power, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import {
  setEmployeeActiveAction,
  updateEmployeeAction,
  upsertEmployeeAction,
} from "@/actions/branch-operations";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import {
  employeeSchema,
  type EmployeeValues,
} from "@/lib/validators/branch-operations";

import { PaginationControls } from "./pagination";
import type { EmployeeRow } from "./types";

const PAGE_SIZE = 10;

function replacePlaceholders(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (acc, [key, value]) => acc.replace(`{${key}}`, value),
    template
  );
}

const AVATAR_COLORS = [
  "from-sky-500 to-blue-600",
  "from-emerald-500 to-teal-600",
  "from-amber-500 to-orange-600",
  "from-violet-500 to-purple-600",
  "from-rose-500 to-pink-600",
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase() || "؟";
}

export function EmployeesPanel({
  dict,
  branchId,
  employees,
}: {
  dict: Dict;
  branchId: string;
  employees: EmployeeRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const [toToggle, setToToggle] = useState<EmployeeRow | null>(null);
  const toToggleTarget = !toToggle?.is_active;

  const pageCount = Math.max(1, Math.ceil(employees.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = employees.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function run(
    op: () => Promise<{ ok: true } | { ok: false; error: string }>,
    success: string
  ) {
    startTransition(async () => {
      const result = await op();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardContent className="p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <p className="text-muted-foreground text-sm">
            {dict.branchDetail.tabEmployees}:{" "}
            <span className="font-medium text-foreground">
              {employees.length}
            </span>
          </p>
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus />
            {dict.branchDetail.addEmployee}
          </Button>
        </div>

        <div className="mt-4">
          {employees.length === 0 ? (
            <div className="grid place-items-center gap-3 py-12 text-center">
              <Users className="text-muted-foreground size-8" />
              <p className="text-muted-foreground text-sm">
                {dict.branchDetail.employeesEmpty}
              </p>
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {visible.map((e) => (
                <li
                  key={e.id}
                  className={
                    "flex items-center gap-3 rounded-lg border p-4 shadow-sm " +
                    (e.is_active ? "" : "opacity-70")
                  }
                >
                  <div
                    className={
                      "bg-gradient-to-br grid size-10 shrink-0 select-none place-items-center rounded-full text-sm font-semibold text-white " +
                      AVATAR_COLORS[
                        e.matricule.charCodeAt(0) % AVATAR_COLORS.length
                      ]
                    }
                  >
                    {initials(e.name)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium">{e.name}</p>
                      {e.is_active ? (
                        <Badge variant="outline" className="text-emerald-600 dark:text-emerald-400">
                          {dict.branchDetail.employeeActive}
                        </Badge>
                      ) : (
                        <Badge variant="secondary">
                          {dict.branchDetail.employeeInactive}
                        </Badge>
                      )}
                    </div>
                    <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-mono text-xs" dir="ltr">
                        #{e.matricule}
                      </span>
                      <span dir="ltr">{formatMoney(dict, e.salary)}</span>
                      <span>/ {dict.branchDetail.salaryHint}</span>
                    </div>
                  </div>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={dict.branches.actions}
                      >
                        <span className="text-muted-foreground text-sm">•••</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuLabel>{e.name}</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => {
                          setEditing(e);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil />
                        {dict.branchDetail.editEmployee}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => setToToggle(e)}
                      >
                        <Power />
                        {e.is_active
                          ? dict.branches.deactivate
                          : dict.branches.activate}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          )}

          <PaginationControls
            dict={dict}
            page={safePage}
            pageCount={pageCount}
            disabled={pending}
            onPage={setPage}
          />
        </div>
      </CardContent>

      <EmployeeFormDialog
        dict={dict}
        branchId={branchId}
        employee={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
      />

      <AlertDialog
        open={toToggle !== null}
        onOpenChange={(open) => !open && setToToggle(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dict.branchDetail.toggleEmployeeTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {replacePlaceholders(dict.branchDetail.toggleEmployeeDescription, {
                name: toToggle?.name ?? "",
                action: toToggleTarget
                  ? dict.branches.activate
                  : dict.branches.deactivate,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {dict.branches.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => {
                if (!toToggle) return;
                run(
                  () =>
                    setEmployeeActiveAction({
                      id: toToggle.id,
                      branch_id: branchId,
                      active: toToggleTarget,
                    }),
                  dict.branchDetail.employeeToggled
                );
                setToToggle(null);
              }}
            >
              {dict.branches.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function EmployeeFormDialog({
  dict,
  branchId,
  employee,
  open,
  onOpenChange,
}: {
  dict: Dict;
  branchId: string;
  employee: EmployeeRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const editing = employee !== null;
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const form = useForm<EmployeeValues>({
    resolver: zodResolver(employeeSchema(dict)),
    defaultValues: {
      branch_id: branchId,
      name: "",
      salary: undefined,
      is_active: true,
    },
  });

  useEffect(() => {
    if (open) {
      form.reset(
        editing
          ? {
              branch_id: branchId,
              name: employee.name,
              salary: employee.salary,
              is_active: employee.is_active,
            }
          : { branch_id: branchId, name: "", salary: undefined, is_active: true }
      );
    }
  }, [open, editing, branchId, employee, form]);

  function onSubmit(values: EmployeeValues) {
    startTransition(async () => {
      const result = editing
        ? await updateEmployeeAction({ ...values, id: employee.id })
        : await upsertEmployeeAction(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(dict.branchDetail.employeeSaved);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? dict.branchDetail.editEmployee : dict.branchDetail.addEmployee}
          </DialogTitle>
          <DialogDescription>
            {dict.branchDetail.matriculeHint}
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
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.branchDetail.employeeName}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={dict.branchDetail.employeeNamePlaceholder}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="salary"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {dict.branchDetail.salary} ({dict.branchDetail.salaryHint})
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      dir="ltr"
                      placeholder={dict.branchDetail.salaryPlaceholder}
                      value={field.value ?? ""}
                      onChange={(e) =>
                        field.onChange(
                          e.target.value === ""
                            ? undefined
                            : Number(e.target.value)
                        )
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {editing ? (
              <FormField
                control={form.control}
                name="is_active"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                    <FormLabel className="text-sm font-medium">
                      {dict.branchDetail.employeeActive}
                    </FormLabel>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        aria-label={dict.branchDetail.employeeActive}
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