"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Power, Users } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { type DefaultValues, type UseFormReturn } from "react-hook-form";

import {
  setEmployeeActiveAction,
  updateEmployeeAction,
  upsertEmployeeAction,
} from "@/actions/branch-operations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { replaceTemplate } from "@/lib/template";
import {
  employeeSchema,
  type EmployeeValues,
} from "@/lib/validators/branch-operations";

import { ConfirmDelete } from "./confirm-delete";
import { CrudPanel } from "./crud-panel";
import { RowFormDialog } from "./row-form-dialog";
import type { EmployeeRow } from "./types";
import { usePagedRows } from "./use-paged-rows";

const PAGE_SIZE = 10;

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
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const [toToggle, setToToggle] = useState<EmployeeRow | null>(null);
  const toToggleTarget = !toToggle?.is_active;

  const { setPage, pageCount, safePage, visible } = usePagedRows(
    employees,
    PAGE_SIZE
  );

  const employeeInitialValues = useMemo<DefaultValues<EmployeeValues>>(
    () =>
      editing
        ? {
            branch_id: branchId,
            name: editing.name,
            salary: editing.salary,
            is_active: editing.is_active,
          }
        : { branch_id: branchId, name: "", salary: undefined, is_active: true },
    [editing, branchId]
  );

  return (
    <>
      <CrudPanel
        dict={dict}
        toolbar={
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
        }
        empty={employees.length === 0}
        emptyState={
          <div className="grid place-items-center gap-3 py-12 text-center">
            <Users className="text-muted-foreground size-8" />
            <p className="text-muted-foreground text-sm">
              {dict.branchDetail.employeesEmpty}
            </p>
          </div>
        }
        page={safePage}
        pageCount={pageCount}
        onPage={setPage}
      >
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
                  AVATAR_COLORS[e.matricule.charCodeAt(0) % AVATAR_COLORS.length]
                }
              >
                {initials(e.name)}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-medium">{e.name}</p>
                  {e.is_active ? (
                    <Badge
                      variant="outline"
                      className="text-emerald-600 dark:text-emerald-400"
                    >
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
                  <DropdownMenuItem onClick={() => setToToggle(e)}>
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
      </CrudPanel>

      <RowFormDialog<EmployeeValues>
        dict={dict}
        open={formOpen}
        onOpenChange={setFormOpen}
        title={
          editing ? dict.branchDetail.editEmployee : dict.branchDetail.addEmployee
        }
        description={dict.branchDetail.matriculeHint}
        submitLabel={editing ? dict.branches.save : dict.branches.create}
        success={dict.branchDetail.employeeSaved}
        resolver={zodResolver(employeeSchema(dict))}
        initialValues={employeeInitialValues}
        onSubmit={(values) =>
          editing
            ? updateEmployeeAction({ ...values, id: editing.id })
            : upsertEmployeeAction(values)
        }
      >
        {(form) => (
          <EmployeeFormFields form={form} dict={dict} editing={editing !== null} />
        )}
      </RowFormDialog>

      <ConfirmDelete
        dict={dict}
        open={toToggle !== null}
        onOpenChange={(open) => !open && setToToggle(null)}
        title={dict.branchDetail.toggleEmployeeTitle}
        description={replaceTemplate(dict.branchDetail.toggleEmployeeDescription, {
          name: toToggle?.name ?? "",
          action: toToggleTarget
            ? dict.branches.activate
            : dict.branches.deactivate,
        })}
        confirmLabel={dict.branches.confirm}
        destructive={false}
        onConfirm={() => {
          const row = toToggle;
          if (!row) return Promise.resolve({ ok: false, error: "" });
          return setEmployeeActiveAction({
            id: row.id,
            branch_id: branchId,
            active: toToggleTarget,
          });
        }}
        success={dict.branchDetail.employeeToggled}
      />
    </>
  );
}

function EmployeeFormFields({
  form,
  dict,
  editing,
}: {
  form: UseFormReturn<EmployeeValues>;
  dict: Dict;
  editing: boolean;
}): ReactNode {
  return (
    <>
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
                    e.target.value === "" ? undefined : Number(e.target.value)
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
    </>
  );
}