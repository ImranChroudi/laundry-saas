"use client";

import { History, Loader2, Pencil } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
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
import type { CounterRow } from "./types";

interface CounterPanelProps {
  dict: Dict;
  counter: CounterRow | null;
  canManage: boolean;
}

export function CounterPanel({ dict, counter, canManage }: CounterPanelProps) {
  const [editing, setEditing] = useState(false);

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

  if (!counter) {
    return (
      <Card>
        <CardContent className="py-8">
          <div className="text-muted-foreground grid place-items-center gap-2 text-center text-sm">
            <History className="size-8" />
            <p>{dict.counters.noCounters}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6">
      {/* Current Counter Card */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-3">
          <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
            <History className="size-5" />
          </span>
          <CardTitle className="text-base">{dict.counters.title}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <p className="text-muted-foreground text-sm">{dict.counters.currentCounter}</p>
              <p className="mt-1 text-3xl font-bold tabular-nums" dir="ltr">
                {counter.current_order_number}
              </p>
            </div>
            <div className="rounded-xl border p-4">
              <p className="text-muted-foreground text-sm">{dict.counters.nextOrder}</p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-primary" dir="ltr">
                {counter.current_order_number + 1}
              </p>
            </div>
          </div>

          {canManage ? (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditing(true)}
                className="w-full sm:w-auto"
              >
                <Pencil />
                {dict.counters.edit}
              </Button>
            </div>
          ) : (
            <p className="text-muted-foreground flex items-center gap-2 text-xs">
              <History className="size-3.5" />
              {dict.counters.superAdminOnly}
            </p>
          )}
        </CardContent>
      </Card>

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
          <p className="text-muted-foreground text-sm text-center py-4">
            {dict.counters.historyEmpty}
          </p>
        </CardContent>
      </Card>

      {editing && (
        <EditCounterDialog
          dict={dict}
          row={counter}
          onClose={() => setEditing(false)}
        />
      )}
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
              <History className="mt-0.5 size-4 shrink-0" />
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