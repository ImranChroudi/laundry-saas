"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { BadgePercent, History, Loader2, Lock, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { increaseOrderCounterAction } from "@/actions/order-counters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Dict } from "@/lib/i18n/dictionaries";
import {
  increaseOrderCounterSchema,
  type IncreaseOrderCounterValues,
} from "@/lib/validators/branch-operations";

export type CounterRow = {
  branch_id: string;
  branch_name: string;
  is_active: boolean;
  current_order_number: number;
};

export type CounterAuditRow = {
  id: string;
  branch_id: string;
  branch_name: string;
  previous_value: number;
  new_value: number;
  created_at: string;
  changed_by_name: string | null;
};

export function CountersBoard({
  dict,
  rows,
  auditRows,
  canManage,
  initialError,
}: {
  dict: Dict;
  rows: CounterRow[];
  auditRows: CounterAuditRow[];
  canManage: boolean;
  initialError: string | null;
}) {
  const [editing, setEditing] = useState<CounterRow | null>(null);

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(dict.branches.dateLocale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    [dict.branches.dateLocale]
  );

  return (
    <div className="grid gap-6">
      <div className="animate-fade-in-up flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-bold">{dict.counters.title}</h1>
        <p className="text-muted-foreground text-sm">{dict.counters.description}</p>
      </div>

      <Card>
        <CardContent>
          {initialError ? (
            <p role="alert" className="text-destructive py-8 text-center text-sm">
              {dict.counters.genericError}
            </p>
          ) : rows.length === 0 ? (
            <div className="text-muted-foreground grid place-items-center gap-2 py-12 text-center text-sm">
              <BadgePercent className="size-8" />
              <p>{dict.branches.noBranches}</p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{dict.counters.branch}</TableHead>
                    <TableHead className="text-end">{dict.counters.currentCounter}</TableHead>
                    <TableHead className="text-end">{dict.counters.nextOrder}</TableHead>
                    {canManage ? (
                      <TableHead className="text-end">{dict.counters.action}</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.branch_id}>
                      <TableCell className="font-medium">
                        <span className="flex items-center gap-2">
                          {row.branch_name}
                          {!row.is_active ? (
                            <Badge variant="secondary">{dict.branches.inactive}</Badge>
                          ) : null}
                        </span>
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {row.current_order_number}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {row.current_order_number + 1}
                      </TableCell>
                      {canManage ? (
                        <TableCell className="text-end">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEditing(row)}
                          >
                            <Pencil />
                            {dict.counters.edit}
                          </Button>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {!canManage ? (
        <p className="text-muted-foreground flex items-center gap-2 text-xs">
          <Lock className="size-3.5" />
          {dict.counters.superAdminOnly}
        </p>
      ) : null}

      {editing ? (
        <EditCounterDialog
          dict={dict}
          row={editing}
          onClose={() => setEditing(null)}
        />
      ) : null}

      {/* Audit / history */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2.5 text-lg">
            <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
              <History className="size-4" />
            </span>
            {dict.counters.historyTitle}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {auditRows.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              {dict.counters.historyEmpty}
            </p>
          ) : (
            <div className="grid gap-2">
              {auditRows.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-col gap-1 rounded-lg border px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{row.branch_name}</span>
                    <span className="text-muted-foreground tabular-nums" dir="ltr">
                      {row.previous_value} → {row.new_value}
                    </span>
                  </div>
                  <div className="text-muted-foreground text-xs">
                    <span>
                      {row.changed_by_name ?? dict.branches.dash}
                    </span>
                    <span className="mx-2">·</span>
                    <span>{dateFmt.format(new Date(row.created_at))}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function EditCounterDialog({
  dict,
  row,
  onClose,
}: {
  dict: Dict;
  row: CounterRow;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const form = useForm<IncreaseOrderCounterValues>({
    resolver: zodResolver(increaseOrderCounterSchema(dict)),
    defaultValues: {
      branch_id: row.branch_id,
      new_value: row.current_order_number,
    },
  });

  function onSubmit(values: IncreaseOrderCounterValues) {
    startTransition(async () => {
      const result = await increaseOrderCounterAction(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (!result.changed) {
        toast.info(dict.counters.noChange);
      } else {
        toast.success(
          dict.counters.updatedSuccess.replace("{number}", String(result.next))
        );
      }
      onClose();
      form.reset();
      router.refresh();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{dict.counters.editTitle}</DialogTitle>
          <DialogDescription>
            {dict.counters.editDescription.replace("{branch}", row.branch_name)}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-4">
            <div className="grid gap-2">
              <FormLabel>{dict.counters.currentCounter}</FormLabel>
              <Input value={row.current_order_number} disabled dir="ltr" />
            </div>

            <FormField
              control={form.control}
              name="new_value"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.counters.newCounter}</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      dir="ltr"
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

            <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/15 px-3 py-2 text-xs text-warning-foreground">
              <BadgePercent className="mt-0.5 size-4 shrink-0" />
              {dict.counters.warning}
            </p>

            <Separator />

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={pending}
              >
                {dict.branches.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                {dict.counters.save}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}