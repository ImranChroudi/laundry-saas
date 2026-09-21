"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus, Receipt, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { deleteExpenseAction, upsertExpenseAction } from "@/actions/branch-operations";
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
  expenseSchema,
  type ExpenseValues,
} from "@/lib/validators/branch-operations";

import { PaginationControls } from "./pagination";
import type { ExpenseRow } from "./types";

const PAGE_SIZE = 10;

export function ExpensesPanel({
  dict,
  branchId,
  expenses,
}: {
  dict: Dict;
  branchId: string;
  expenses: ExpenseRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [month, setMonth] = useState<string>("current");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<ExpenseRow | null>(null);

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
  const monthFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(dict.branches.dateLocale, {
        month: "long",
        year: "numeric",
      }),
    [dict.branches.dateLocale]
  );

  const monthOptions = useMemo(() => {
    const current = new Date().toISOString().slice(0, 7);
    const keys = new Set(expenses.map((e) => e.created_at.slice(0, 7)));
    return [...keys].filter((k) => k !== current).sort((a, b) => b.localeCompare(a));
  }, [expenses]);

  const filtered = useMemo(() => {
    if (month === "all") return expenses;
    const prefix = month === "current" ? new Date().toISOString().slice(0, 7) : month;
    return expenses.filter((e) => e.created_at.startsWith(prefix));
  }, [expenses, month]);

  const total = useMemo(
    () => filtered.reduce((sum, e) => sum + Number(e.amount), 0),
    [filtered]
  );

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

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
          <div className="flex flex-wrap items-center gap-3">
            <Select
              value={month}
              onValueChange={(v) => {
                setMonth(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-52" aria-label={dict.branchDetail.monthFilter}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="current">
                  {monthFmt.format(new Date())}
                </SelectItem>
                {monthOptions.map((m) => (
                  <SelectItem key={m} value={m}>
                    {monthFmt.format(new Date(`${m}-01T00:00:00`))}
                  </SelectItem>
                ))}
                <SelectItem value="all">{dict.branchDetail.allTime}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-sm">
              {dict.branchDetail.amountsSum}:{" "}
              <span className="font-medium" dir="ltr">
                {formatMoney(dict, total)}
              </span>
            </p>
          </div>
          <Button
            onClick={() => {
              setFormOpen(true);
            }}
          >
            <Plus />
            {dict.branchDetail.addExpense}
          </Button>
        </div>

        <div className="mt-4">
          {expenses.length === 0 ? (
            <div className="grid place-items-center gap-3 py-12 text-center">
              <Receipt className="text-muted-foreground size-8" />
              <p className="text-muted-foreground text-sm">
                {dict.branchDetail.expensesEmpty}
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
                      <TableHead>{dict.branchDetail.description}</TableHead>
                      <TableHead className="text-end">
                        {dict.branchDetail.amountLabel}
                      </TableHead>
                      <TableHead>{dict.branches.created}</TableHead>
                      <TableHead className="text-end">
                        {dict.branches.actions}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="font-medium">
                          {e.description}
                        </TableCell>
                        <TableCell className="text-end font-medium" dir="ltr">
                          {formatMoney(dict, e.amount)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">
                          {dateFmt.format(new Date(e.created_at))}
                        </TableCell>
                        <TableCell className="text-end">
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={pending}
                            aria-label={dict.branchDetail.deleteExpenseTitle}
                            onClick={() => setToDelete(e)}
                          >
                            <Trash2 />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile / tablet < md: cards */}
              <div className="grid gap-3 md:hidden">
                {visible.map((e) => (
                  <div key={e.id} className="rounded-lg border p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{e.description}</span>
                      <span className="font-medium" dir="ltr">
                        {formatMoney(dict, e.amount)}
                      </span>
                    </div>
                    <div className="text-muted-foreground mt-1 text-xs">
                      {dateFmt.format(new Date(e.created_at))}
                    </div>
                    <div className="mt-3 flex justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pending}
                        className="text-destructive"
                        onClick={() => setToDelete(e)}
                      >
                        <Trash2 />
                        {dict.branchDetail.deleteExpenseTitle}
                      </Button>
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

      <ExpenseFormDialog
        dict={dict}
        branchId={branchId}
        open={formOpen}
        onOpenChange={setFormOpen}
      />

      <AlertDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dict.branchDetail.deleteExpenseTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {replacePlaceholders(dict.branchDetail.deleteExpenseDescription, {
                description: toDelete?.description ?? "",
                amount: toDelete
                  ? formatMoney(dict, toDelete.amount)
                  : "",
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
                    deleteExpenseAction({
                      id: toDelete.id,
                      branch_id: branchId,
                    }),
                  dict.branchDetail.expenseDeleted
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

function replacePlaceholders(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (acc, [key, value]) => acc.replace(`{${key}}`, value),
    template
  );
}

function ExpenseFormDialog({
  dict,
  branchId,
  open,
  onOpenChange,
}: {
  dict: Dict;
  branchId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const form = useForm<ExpenseValues>({
    resolver: zodResolver(expenseSchema(dict)),
    defaultValues: { branch_id: branchId, amount: undefined, description: "" },
  });

  useEffect(() => {
    if (open) form.reset({ branch_id: branchId, amount: undefined, description: "" });
  }, [open, branchId, form]);

  function onSubmit(values: ExpenseValues) {
    startTransition(async () => {
      const result = await upsertExpenseAction(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(dict.branchDetail.expenseSaved);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{dict.branchDetail.addExpense}</DialogTitle>
          <DialogDescription>{dict.branchDetail.description}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="grid gap-4"
          >
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.branchDetail.description}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={dict.branchDetail.descriptionPlaceholder}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.branchDetail.amountLabel}</FormLabel>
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
                {dict.branches.save}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}