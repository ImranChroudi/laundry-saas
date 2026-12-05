"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus, Receipt, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { type DefaultValues, type UseFormReturn } from "react-hook-form";

import {
  deleteExpenseAction,
  upsertExpenseAction,
} from "@/actions/branch-operations";
import {
  BranchSelect,
  type BranchOption,
} from "@/components/admin/branch-select";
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
import { replaceTemplate } from "@/lib/template";
import {
  expenseSchema,
  type ExpenseValues,
} from "@/lib/validators/branch-operations";

import { ConfirmDelete } from "./confirm-delete";
import { CrudPanel } from "./crud-panel";
import { RowFormDialog } from "./row-form-dialog";
import type { ExpenseRow } from "./types";
import { usePagedRows } from "./use-paged-rows";

const PAGE_SIZE = 10;

export function ExpensesPanel({
  dict,
  branchId,
  expenses,
  branches,
}: {
  dict: Dict;
  branchId?: string;
  expenses: ExpenseRow[];
  branches?: BranchOption[];
}) {
  console.log("expenses", expenses);
  const router = useRouter();
  const [month, setMonth] = useState<string>("current");
  const [branchFilter, setBranchFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<ExpenseRow | null>(null);
  const [pendingExpense, setPendingExpense] = useState<ExpenseValues | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const multiBranch = !!branches && branches.length > 0;
  const branchNames = useMemo(
    () => new Map((branches ?? []).map((branch) => [branch.id, branch.name])),
    [branches],
  );
  const scoped = useMemo(
    () =>
      multiBranch && branchFilter !== "all"
        ? expenses.filter((e) => e.branch_id === branchFilter)
        : expenses,
    [expenses, branchFilter, multiBranch],
  );

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(dict.branches.dateLocale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    [dict.branches.dateLocale],
  );
  const monthFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(dict.branches.dateLocale, {
        month: "long",
        year: "numeric",
      }),
    [dict.branches.dateLocale],
  );

  const monthOptions = useMemo(() => {
    const current = new Date().toISOString().slice(0, 7);
    const keys = new Set(scoped.map((e) => e.created_at.slice(0, 7)));
    return [...keys]
      .filter((k) => k !== current)
      .sort((a, b) => b.localeCompare(a));
  }, [scoped]);

  const filtered = useMemo(() => {
    if (month === "all") return scoped;
    const prefix =
      month === "current" ? new Date().toISOString().slice(0, 7) : month;
    return scoped.filter((e) => e.created_at.startsWith(prefix));
  }, [scoped, month]);

  const total = useMemo(
    () => filtered.reduce((sum, e) => sum + Number(e.amount), 0),
    [filtered],
  );

  const { setPage, pageCount, safePage, visible } = usePagedRows(
    filtered,
    PAGE_SIZE,
  );

  const defaultBranchId =
    branchFilter !== "all"
      ? branchFilter
      : (branchId ?? (branches?.length === 1 ? branches[0].id : ""));

  const expenseInitialValues = useMemo<DefaultValues<ExpenseValues>>(
    () => ({ branch_id: defaultBranchId, amount: undefined, description: "" }),
    [defaultBranchId],
  );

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
              <Select
                value={month}
                onValueChange={(v) => {
                  setMonth(v);
                  setPage(1);
                }}
              >
                <SelectTrigger
                  className="w-full sm:w-52"
                  aria-label={dict.branchDetail.monthFilter}
                >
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
                  <SelectItem value="all">
                    {dict.branchDetail.allTime}
                  </SelectItem>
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
        }
        empty={expenses?.length === 0}
        emptyState={
          <div className="grid place-items-center gap-3 py-12 text-center">
            <Receipt className="text-muted-foreground size-8" />
            <p className="text-muted-foreground text-sm">
              {dict.branchDetail.expensesEmpty}
            </p>
          </div>
        }
        noResults={
          filtered.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              {dict.branchDetail.noResults}
            </p>
          ) : undefined
        }
        page={safePage}
        pageCount={pageCount}
        onPage={setPage}
      >
        {/* Desktop / tablet ≥ md: table */}
        <div className="hidden overflow-x-auto rounded-lg border md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{dict.branchDetail.description}</TableHead>
                {multiBranch ? (
                  <TableHead>{dict.catalog.branch}</TableHead>
                ) : null}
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
                  <TableCell className="font-medium">{e.description}</TableCell>
                  {multiBranch ? (
                    <TableCell className="text-muted-foreground text-sm">
                      {branchNames.get(e.branch_id) ?? "—"}
                    </TableCell>
                  ) : null}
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
                {multiBranch ? (
                  <span className="me-2">
                    {dict.catalog.branch}: {branchNames.get(e.branch_id) ?? "—"}
                  </span>
                ) : null}
                {dateFmt.format(new Date(e.created_at))}
              </div>
              <div className="mt-3 flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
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
      </CrudPanel>

      <RowFormDialog<ExpenseValues>
        dict={dict}
        open={formOpen}
        onOpenChange={setFormOpen}
        title={dict.branchDetail.addExpense}
        description={dict.branchDetail.description}
        submitLabel={dict.branches.save}
        resolver={zodResolver(expenseSchema(dict))}
        initialValues={expenseInitialValues}
        onSubmit={(values) => {
          setPendingExpense(values);
          setConfirmOpen(true);
          return Promise.resolve({ ok: true });
        }}
      >
        {(form) => (
          <ExpenseFormFields form={form} dict={dict} branches={branches} />
        )}
      </RowFormDialog>

      <ConfirmDelete
        dict={dict}
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={dict.branchDetail.deleteExpenseTitle}
        description={replaceTemplate(
          dict.branchDetail.deleteExpenseDescription,
          {
            description: toDelete?.description ?? "",
            amount: toDelete ? formatMoney(dict, toDelete.amount) : "",
          },
        )}
        onConfirm={() => {
          const row = toDelete;
          if (!row) return Promise.resolve({ ok: false, error: "" });
          return deleteExpenseAction({ id: row.id, branch_id: row.branch_id });
        }}
        success={dict.branchDetail.expenseDeleted}
      />

      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open && !confirming) {
            setConfirmOpen(false);
            setPendingExpense(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{dict.branchDetail.addExpense}</DialogTitle>
            <DialogDescription>
              {dict.branchDetail.deductFromCashConfirm}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              disabled={confirming}
              onClick={() => {
                setConfirmOpen(false);
                setPendingExpense(null);
              }}
            >
              {dict.branches.cancel}
            </Button>
            <Button
              variant="outline"
              disabled={confirming}
              onClick={async () => {
                if (!pendingExpense) return;
                setConfirming(true);
                const result = await upsertExpenseAction({
                  ...pendingExpense,
                  deduct_from_cash: false,
                });
                setConfirming(false);
                if (!result.ok) {
                  toast.error(result.error);
                  return;
                }
                toast.success(dict.branchDetail.expenseSaved);
                setConfirmOpen(false);
                setPendingExpense(null);
                router.refresh();
              }}
            >
              {confirming ? <Loader2 className="animate-spin" /> : null}
              {dict.branchDetail.saveWithoutDeduct}
            </Button>
            <Button
              disabled={confirming}
              onClick={async () => {
                if (!pendingExpense) return;
                setConfirming(true);
                const result = await upsertExpenseAction({
                  ...pendingExpense,
                  deduct_from_cash: true,
                });
                setConfirming(false);
                if (!result.ok) {
                  toast.error(result.error);
                  return;
                }
                toast.success(dict.branchDetail.expenseSaved);
                setConfirmOpen(false);
                setPendingExpense(null);
                router.refresh();
              }}
            >
              {confirming ? <Loader2 className="animate-spin" /> : null}
              {dict.branchDetail.deductAndSave}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ExpenseFormFields({
  form,
  dict,
  branches,
}: {
  form: UseFormReturn<ExpenseValues>;
  dict: Dict;
  branches?: BranchOption[];
}): ReactNode {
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
                    e.target.value === "" ? undefined : Number(e.target.value),
                  )
                }
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
