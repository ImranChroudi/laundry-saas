"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import {
  restoreServiceAction,
  softDeleteServiceAction,
  updateServiceAction,
  upsertServiceAction,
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
import {
  serviceSchema,
  type ServiceValues,
} from "@/lib/validators/branch-operations";

import { PaginationControls } from "./pagination";
import type { ServiceRow } from "./types";

const PAGE_SIZE = 8;

function replacePlaceholders(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (acc, [key, value]) => acc.replace(`{${key}}`, value),
    template
  );
}

export function ServicesPanel({
  dict,
  branchId,
  services,
}: {
  dict: Dict;
  branchId: string;
  services: ServiceRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [showDeleted, setShowDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceRow | null>(null);
  const [toDelete, setToDelete] = useState<ServiceRow | null>(null);

  const rows = useMemo(
    () => (showDeleted ? services : services.filter((s) => !s.is_deleted)),
    [services, showDeleted]
  );

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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

        <div className="mt-4">
          {services.length === 0 ? (
            <div className="grid place-items-center gap-3 py-12 text-center">
              <CheckCircle2 className="text-muted-foreground size-8" />
              <p className="text-muted-foreground text-sm">
                {dict.branchDetail.servicesEmpty}
              </p>
            </div>
          ) : visible.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              {dict.branchDetail.noResults}
            </p>
          ) : (
            <>
              {/* Desktop / tablet ≥ md: table */}
              <div className="hidden overflow-x-auto rounded-lg border md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{dict.branchDetail.serviceName}</TableHead>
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
                            <Badge variant="default">
                              {dict.branches.active}
                            </Badge>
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
                                    branch_id: branchId,
                                  }),
                                dict.branchDetail.serviceRestored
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
                        <Badge variant="destructive">
                          {dict.branches.deleted}
                        </Badge>
                      ) : (
                        <Badge variant="default">
                          {dict.branches.active}
                        </Badge>
                      )}
                    </div>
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
                                branch_id: branchId,
                              }),
                            dict.branchDetail.serviceRestored
                          )
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>

              <PaginationControls
                dict={dict}
                page={safePage}
                pageCount={pageCount}
                disabled={pending}
                onPage={setPage}
              />
            </>
          )}
        </div>
      </CardContent>

      <ServiceFormDialog
        dict={dict}
        branchId={branchId}
        service={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
      />

      <AlertDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dict.branchDetail.deleteServiceTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {replacePlaceholders(dict.branchDetail.deleteServiceDescription, {
                name: toDelete?.name ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {dict.branches.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={() => {
                if (!toDelete) return;
                run(
                  () =>
                    softDeleteServiceAction({
                      id: toDelete.id,
                      branch_id: branchId,
                    }),
                  dict.branchDetail.serviceDeleted
                );
                setToDelete(null);
              }}
            >
              {dict.branches.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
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

function ServiceFormDialog({
  dict,
  branchId,
  service,
  open,
  onOpenChange,
}: {
  dict: Dict;
  branchId: string;
  service: ServiceRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const editing = service !== null;
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const form = useForm<ServiceValues>({
    resolver: zodResolver(serviceSchema(dict)),
    defaultValues: {
      branch_id: branchId,
      name: "",
      price: undefined,
      has_serial: false,
      serial_number: "",
    },
  });
  const hasSerial = useWatch({ control: form.control, name: "has_serial" });

  useEffect(() => {
    if (open) {
      form.reset(
        editing
          ? {
              branch_id: branchId,
              name: service.name,
              price: service.price,
              has_serial: service.has_serial,
              serial_number: service.serial_number ?? "",
            }
          : {
              branch_id: branchId,
              name: "",
              price: undefined,
              has_serial: false,
              serial_number: "",
            }
      );
    }
  }, [open, editing, branchId, service, form]);

  function onSubmit(values: ServiceValues) {
    startTransition(async () => {
      const result = editing
        ? await updateServiceAction({ ...values, id: service.id })
        : await upsertServiceAction(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(dict.branchDetail.serviceSaved);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? dict.branchDetail.editService : dict.branchDetail.addService}
          </DialogTitle>
          <DialogDescription>{dict.branchDetail.servicesEmpty}</DialogDescription>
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