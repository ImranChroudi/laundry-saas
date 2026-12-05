"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { type DefaultValues, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import {
  restoreServiceAction,
  softDeleteServiceAction,
  updateServiceAction,
  upsertServiceAction,
} from "@/actions/branch-operations";
import {
  BranchSelect,
  type BranchOption,
} from "@/components/admin/branch-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { replaceTemplate } from "@/lib/template";
import {
  serviceSchema,
  type ServiceValues,
} from "@/lib/validators/branch-operations";

import { ConfirmDelete } from "./confirm-delete";
import { CrudPanel } from "./crud-panel";
import { RowFormDialog } from "./row-form-dialog";
import type { ServiceRow } from "./types";
import { usePagedRows } from "./use-paged-rows";

const PAGE_SIZE = 8;

export function ServicesPanel({
  dict,
  branchId,
  services,
  branches,
}: {
  dict: Dict;
  branchId?: string;
  services: ServiceRow[];
  branches?: BranchOption[];
}) {
  console.log("services panel", services);
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [showDeleted, setShowDeleted] = useState(false);
  const [branchFilter, setBranchFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceRow | null>(null);
  const [toDelete, setToDelete] = useState<ServiceRow | null>(null);

  const multiBranch = !!branches && branches.length > 0;
  const branchNames = useMemo(
    () => new Map((branches ?? []).map((branch) => [branch.id, branch.name])),
    [branches],
  );
  const scoped = useMemo(
    () =>
      multiBranch && branchFilter !== "all"
        ? services.filter((s) => s.branch_id === branchFilter)
        : services,
    [services, branchFilter, multiBranch],
  );

  const rows = useMemo(
    () => (showDeleted ? scoped : scoped.filter((s) => !s.is_deleted)),
    [scoped, showDeleted],
  );

  const { setPage, pageCount, safePage, visible } = usePagedRows(
    rows,
    PAGE_SIZE,
  );

  const defaultBranchId =
    branchFilter !== "all"
      ? branchFilter
      : (branchId ?? (branches?.length === 1 ? branches[0].id : ""));

  const serviceInitialValues = useMemo<DefaultValues<ServiceValues>>(
    () =>
      editing
        ? {
            branch_id: editing.branch_id,
            name: editing.name,
            price: editing.price,
            has_serial: editing.has_serial,
            serial_number: editing.serial_number ?? "",
          }
        : {
            branch_id: defaultBranchId,
            name: "",
            price: undefined,
            has_serial: false,
            serial_number: "",
          },
    [editing, defaultBranchId],
  );

  function run(
    op: () => Promise<{ ok: true } | { ok: false; error: string }>,
    success: string,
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
    <>
      <CrudPanel
        dict={dict}
        toolbar={
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              {multiBranch ? (
                <div className="w-full sm:w-52">
                  <BranchSelect
                    value={branchFilter}
                    onChange={(value) => {
                      setBranchFilter(value);
                      setPage(1);
                    }}
                    branches={branches}
                    allLabel={dict.catalog.allBranches}
                    placeholder={dict.catalog.chooseBranch}
                  />
                </div>
              ) : null}
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={showDeleted}
                  onCheckedChange={(v) => {
                    setShowDeleted(v === true);
                    setPage(1);
                  }}
                />
                {dict.branchDetail.showDeletedServices}
              </label>
            </div>
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus />
              {dict.branchDetail.addService}
            </Button>
          </div>
        }
        empty={services?.length === 0}
        emptyState={
          <div className="grid place-items-center gap-3 py-12 text-center">
            <CheckCircle2 className="text-muted-foreground size-8" />
            <p className="text-muted-foreground text-sm">
              {dict.branchDetail.servicesEmpty}
            </p>
          </div>
        }
        noResults={
          rows.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              {dict.branchDetail.noResults}
            </p>
          ) : undefined
        }
        page={safePage}
        pageCount={pageCount}
        onPage={setPage}
        disabled={pending}
      >
        {/* Desktop / tablet ≥ md: table */}
        <div className="hidden overflow-x-auto rounded-lg border md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{dict.branchDetail.serviceName}</TableHead>
                {multiBranch ? (
                  <TableHead>{dict.catalog.branch}</TableHead>
                ) : null}
                <TableHead>{dict.branchDetail.price}</TableHead>
                <TableHead>{dict.branchDetail.serialNumber}</TableHead>
                <TableHead>{dict.branches.status}</TableHead>
                <TableHead className="text-end">
                  {dict.branches.actions}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  {multiBranch ? (
                    <TableCell className="text-muted-foreground text-sm">
                      {branchNames.get(s.branch_id) ?? "—"}
                    </TableCell>
                  ) : null}
                  <TableCell className="font-medium" dir="ltr">
                    {formatMoney(dict, s.price)}
                  </TableCell>
                  <TableCell dir="ltr">
                    {s.has_serial ? (
                      <Badge variant="outline" className="font-mono">
                        {s.serial_number || "—"}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {s.is_deleted ? (
                      <Badge variant="destructive">
                        {dict.branches.deleted}
                      </Badge>
                    ) : (
                      <Badge variant="default">{dict.branches.active}</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-end">
                    <ServiceRowActions
                      dict={dict}
                      service={s}
                      onEdit={() => {
                        setEditing(s);
                        setFormOpen(true);
                      }}
                      onDelete={() => setToDelete(s)}
                      onRestore={() =>
                        run(
                          () =>
                            restoreServiceAction({
                              id: s.id,
                              branch_id: s.branch_id,
                            }),
                          dict.branchDetail.serviceRestored,
                        )
                      }
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Mobile / tablet < md: cards */}
        <div className="grid gap-3 md:hidden">
          {visible.map((s) => (
            <div key={s.id} className="rounded-lg border p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{s.name}</span>
                {s.is_deleted ? (
                  <Badge variant="destructive">{dict.branches.deleted}</Badge>
                ) : (
                  <Badge variant="default">{dict.branches.active}</Badge>
                )}
              </div>
              {multiBranch ? (
                <p className="text-muted-foreground mt-1 text-xs">
                  {dict.catalog.branch}: {branchNames.get(s.branch_id) ?? "—"}
                </p>
              ) : null}
              <dl className="text-muted-foreground mt-2 grid gap-1 text-sm">
                <div className="flex items-center gap-2">
                  <dd className="ms-0 font-medium" dir="ltr">
                    {formatMoney(dict, s.price)}
                  </dd>
                </div>
                {s.has_serial ? (
                  <div dir="ltr" className="font-mono text-xs">
                    {s.serial_number || "—"}
                  </div>
                ) : null}
              </dl>
              <div className="mt-3 flex justify-end">
                <ServiceRowActions
                  dict={dict}
                  service={s}
                  onEdit={() => {
                    setEditing(s);
                    setFormOpen(true);
                  }}
                  onDelete={() => setToDelete(s)}
                  onRestore={() =>
                    run(
                      () =>
                        restoreServiceAction({
                          id: s.id,
                          branch_id: s.branch_id,
                        }),
                      dict.branchDetail.serviceRestored,
                    )
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </CrudPanel>
      

      <RowFormDialog<ServiceValues>
        dict={dict}
        open={formOpen}
        onOpenChange={setFormOpen}
        title={
          editing ? dict.branchDetail.editService : dict.branchDetail.addService
        }
        description={dict.branchDetail.servicesEmpty}
        submitLabel={editing ? dict.branches.save : dict.branches.create}
        success={dict.branchDetail.serviceSaved}
        resolver={zodResolver(serviceSchema(dict))}
        initialValues={serviceInitialValues}
        onSubmit={(values) =>
          editing
            ? updateServiceAction({ ...values, id: editing.id })
            : upsertServiceAction(values)
        }
      >
        {(form) => (
          <ServiceFormFields
            form={form}
            dict={dict}
            branches={branches}
            editing={editing !== null}
          />
        )}
      </RowFormDialog>

      <ConfirmDelete
        dict={dict}
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={dict.branchDetail.deleteServiceTitle}
        description={replaceTemplate(
          dict.branchDetail.deleteServiceDescription,
          {
            name: toDelete?.name ?? "",
          },
        )}
        onConfirm={() => {
          const row = toDelete;
          if (!row) return Promise.resolve({ ok: false, error: "" });
          return softDeleteServiceAction({ id: row.id, branch_id: row.branch_id });
        }}
        success={dict.branchDetail.serviceDeleted}
      />
    </>
  );
}

function ServiceRowActions({
  dict,
  service,
  onEdit,
  onDelete,
  onRestore,
}: {
  dict: Dict;
  service: ServiceRow;
  onEdit: () => void;
  onDelete: () => void;
  onRestore: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={dict.branches.actions}>
          {service.is_deleted ? (
            <RotateCcw />
          ) : (
            <span className="text-muted-foreground text-sm">•••</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{service.name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {service.is_deleted ? (
          <DropdownMenuItem onClick={onRestore}>
            <RotateCcw />
            {dict.branchDetail.restoreService}
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem onClick={onEdit}>
              <Pencil />
              {dict.branchDetail.editService}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash2 />
              {dict.branches.delete}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ServiceFormFields({
  form,
  dict,
  branches,
  editing,
}: {
  form: UseFormReturn<ServiceValues>;
  dict: Dict;
  branches?: BranchOption[];
  editing: boolean;
}): ReactNode {
  const hasSerial = form.watch("has_serial");
  return (
    <>
      {branches ? (
        <FormField
          control={form.control}
          name="branch_id"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{dict.catalog.branch}</FormLabel>
              <FormControl>
                <BranchSelect
                  value={field.value}
                  onChange={field.onChange}
                  branches={branches}
                  placeholder={dict.catalog.chooseBranch}
                  disabled={editing}
                />
              </FormControl>
              {branches.length === 0 ? (
                <p className="text-muted-foreground text-xs">
                  {dict.branches.noBranches}
                </p>
              ) : null}
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}

      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{dict.branchDetail.serviceName}</FormLabel>
            <FormControl>
              <Input
                placeholder={dict.branchDetail.serviceNamePlaceholder}
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="price"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{dict.branchDetail.price}</FormLabel>
            <FormControl>
              <Input
                type="number"
                step="0.01"
                min="0"
                dir="ltr"
                placeholder="0.00"
                value={field.value ?? ""}
                onChange={(e) =>
                  field.onChange(
                    e.target.value === "" ? undefined : Number(e.target.value),
                  )
                }
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="has_serial"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
            <FormLabel className="text-sm font-medium">
              {dict.branchDetail.hasSerial}
            </FormLabel>
            <FormControl>
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
                aria-label={dict.branchDetail.hasSerial}
              />
            </FormControl>
          </FormItem>
        )}
      />

      {hasSerial ? (
        <FormField
          control={form.control}
          name="serial_number"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{dict.branchDetail.serialNumber}</FormLabel>
              <FormControl>
                <Input
                  dir="ltr"
                  placeholder={dict.branchDetail.serialNumberPlaceholder}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}
    </>
  );
}
