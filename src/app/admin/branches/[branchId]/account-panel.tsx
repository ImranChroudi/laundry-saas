"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, KeyRound, Loader2, Mail, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import {
  createBranchUserAction,
  resetBranchUserPasswordAction,
} from "@/actions/branch-account";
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
import type { Dict } from "@/lib/i18n/dictionaries";
import {
  branchUserPasswordFormSchema,
  type BranchUserPasswordFormValues,
} from "@/lib/validators/branch-account";

import type { DetailBranch } from "./types";

export function AccountPanel({
  dict,
  branch,
  hasAccount,
  canManageAccount,
}: {
  dict: Dict;
  branch: DetailBranch;
  hasAccount: boolean;
  canManageAccount: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"create" | "reset" | null>(null);

  function refresh() {
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-4" />
            {dict.branchDetail.tabAccount}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            {dict.branchDetail.accountDescription}
          </p>

          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <dt className="text-muted-foreground">
                {dict.branchDetail.accountEmailLabel}
              </dt>
              <dd className="flex min-w-0 items-center gap-1.5" dir="ltr">
                <Mail className="size-3.5 shrink-0" />
                <span className="min-w-0 break-all font-medium">
                  {branch.email}
                </span>
              </dd>
            </div>

            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <dt className="text-muted-foreground">
                {dict.branchDetail.accountRoleLabel}
              </dt>
              <dd>
                <Badge variant="outline">{dict.branchDetail.accountRole}</Badge>
              </dd>
            </div>

            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <dt className="text-muted-foreground">{dict.branches.status}</dt>
              <dd>
                {hasAccount ? (
                  <Badge variant="default">
                    {dict.branchDetail.accountExists}
                  </Badge>
                ) : (
                  <Badge variant="secondary">
                    {dict.branchDetail.accountNotCreated}
                  </Badge>
                )}
              </dd>
            </div>
          </dl>

          <div className="mt-6">
            {canManageAccount ? (
              <Button
                onClick={() => setMode(hasAccount ? "reset" : "create")}
                className="w-full sm:w-auto"
              >
                {hasAccount
                  ? dict.branchDetail.resetPassword
                  : dict.branchDetail.createAccount}
              </Button>
            ) : (
              <div className="flex items-center gap-1.5 text-sm">
                <ShieldCheck className="text-muted-foreground size-4" />
                <span className="text-muted-foreground">
                  {dict.branchDetail.superAdminOnly}
                </span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <BranchUserPasswordDialog
        key={mode ?? "closed"}
        dict={dict}
        branchId={branch.id}
        mode={mode}
        onOpenChange={(next) => setMode(next ? mode : null)}
        onDone={refresh}
      />
    </div>
  );
}

function BranchUserPasswordDialog({
  dict,
  branchId,
  mode,
  onOpenChange,
  onDone,
}: {
  dict: Dict;
  branchId: string;
  mode: "create" | "reset" | null;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [show, setShow] = useState(false);

  const form = useForm<BranchUserPasswordFormValues>({
    resolver: zodResolver(branchUserPasswordFormSchema(dict)),
    defaultValues: { password: "", confirmPassword: "" },
  });

  function onSubmit(values: BranchUserPasswordFormValues) {
    if (!mode) return;
    startTransition(async () => {
      const result =
        mode === "create"
          ? await createBranchUserAction({ branch_id: branchId, password: values.password })
          : await resetBranchUserPasswordAction({ branch_id: branchId, password: values.password });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        mode === "create"
          ? dict.branchDetail.createAccountSuccess
          : dict.branchDetail.resetPasswordSuccess
      );
      onOpenChange(false);
      onDone();
      router.refresh();
    });
  }

  const isCreate = mode === "create";

  return (
    <Dialog open={mode !== null} onOpenChange={(open) => !open && onOpenChange(false)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isCreate
              ? dict.branchDetail.createAccountTitle
              : dict.branchDetail.resetPasswordTitle}
          </DialogTitle>
          <DialogDescription>
            {dict.branchDetail.accountPasswordHint}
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
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.branchDetail.accountPassword}</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Input
                        type={show ? "text" : "password"}
                        placeholder="••••••••"
                        autoComplete="off"
                        className="pe-10"
                        {...field}
                      />
                      <button
                        type="button"
                        onClick={() => setShow((s) => !s)}
                        className="text-muted-foreground hover:text-foreground absolute top-1/2 end-3 -translate-y-1/2"
                        aria-label={
                          show ? dict.login.hidePassword : dict.login.showPassword
                        }
                      >
                        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.branchDetail.accountConfirmPassword}</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      autoComplete="off"
                      placeholder="••••••••"
                      {...field}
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
                {isCreate
                  ? dict.branchDetail.createAccount
                  : dict.branchDetail.resetPassword}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}