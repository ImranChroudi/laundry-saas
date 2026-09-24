"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Banknote, Loader2, Minus, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { adjustCashAction } from "@/actions/branch-operations";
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
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import {
  adjustCashSchema,
  type AdjustCashValues,
} from "@/lib/validators/branch-operations";

import type { CashLogRow, DetailBranch } from "./types";

export function CashPanel({
  dict,
  branch,
  logs,
  canAdjustCash,
}: {
  dict: Dict;
  branch: DetailBranch;
  logs: CashLogRow[];
  canAdjustCash: boolean;
}) {
  const [open, setOpen] = useState(false);

  // Calculate balance from cash log entries
  const calculatedBalance = useMemo(
    () => logs.reduce((sum, log) => sum + Number(log.amount), 0),
    [logs]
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
    [dict.branches.dateLocale]
  );

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-muted-foreground flex items-center gap-2 text-sm font-medium">
              <Banknote className="size-4" />
              {dict.branchDetail.cashBalance}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p
              className="text-3xl font-semibold"
              dir="ltr"
            >
              {formatMoney(dict, calculatedBalance)}
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              {dict.branchDetail.cashBalanceHint}
            </p>
            {canAdjustCash ? (
              <Button className="mt-4" onClick={() => setOpen(true)}>
                <Pencil />
                {dict.branchDetail.adjustCash}
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{dict.branchDetail.cashLog}</CardTitle>
          </CardHeader>
          <CardContent>
            {logs.length === 0 ? (
              <p className="text-muted-foreground py-2 text-sm">
                {dict.branchDetail.noCashLogs}
              </p>
            ) : (
              <ul className="space-y-3">
                {logs.map((log) => (
                  <li key={log.id}>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-medium ${log.amount >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}
                        dir="ltr"
                      >
                        {log.amount >= 0 ? "+" : "−"}
                        {formatMoney(dict, Math.abs(log.amount))}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {dateFmt.format(new Date(log.created_at))}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className="text-muted-foreground text-sm">
                        {log.note?.trim()
                          ? log.note
                          : "—"}
                      </p>
                      <Badge variant="outline" className="shrink-0">
                        {dict.branchDetail.logBy}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <CashAdjustDialog
        dict={dict}
        branchId={branch.id}
        open={open}
        onOpenChange={setOpen}
      />
    </div>
  );
}

function CashAdjustDialog({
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

  const form = useForm<AdjustCashValues>({
    resolver: zodResolver(adjustCashSchema(dict)),
    defaultValues: { branch_id: branchId, amount: undefined, subtract: false, note: "" },
  });
  const subtract = useWatch({ control: form.control, name: "subtract" });

  function onOpenChangeSafe(next: boolean) {
    if (pending) return;
    if (!next) form.reset({ branch_id: branchId, amount: undefined, subtract: false, note: "" });
    onOpenChange(next);
  }

  function onSubmit(values: AdjustCashValues) {
    startTransition(async () => {
      const result = await adjustCashAction(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(dict.branchDetail.adjustSuccess);
      onOpenChange(false);
      form.reset();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChangeSafe}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{dict.branchDetail.adjustCash}</DialogTitle>
          <DialogDescription>{dict.branchDetail.adjustInfo}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="grid gap-4"
          >
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={subtract ? "outline" : "default"}
                onClick={() => form.setValue("subtract", false)}
              >
                <Plus />
                {dict.branchDetail.add}
              </Button>
              <Button
                type="button"
                variant={subtract ? "default" : "outline"}
                onClick={() => form.setValue("subtract", true)}
              >
                <Minus />
                {dict.branchDetail.deduct}
              </Button>
            </div>

            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {subtract
                      ? dict.branchDetail.amountToDeduct
                      : dict.branchDetail.amountToAdd}
                  </FormLabel>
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
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.branchDetail.note}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={dict.branchDetail.notePlaceholder}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Separator />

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
                {dict.branchDetail.submitAdjust}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}