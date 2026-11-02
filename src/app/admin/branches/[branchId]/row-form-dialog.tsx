"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useTransition, type ReactNode } from "react";
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Resolver,
  type UseFormReturn,
} from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { ActionResult } from "./confirm-delete";

export function RowFormDialog<
  TFieldValues extends FieldValues,
  TContext = unknown,
  TTransformedValues extends FieldValues | undefined = TFieldValues,
>({
  dict,
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  success,
  resolver,
  initialValues,
  onSubmit,
  children,
}: {
  dict: Dict;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  submitLabel: string;
  success?: string;
  resolver: Resolver<TFieldValues, TContext, TTransformedValues>;
  initialValues: DefaultValues<TFieldValues>;
  onSubmit: (values: TTransformedValues) => Promise<ActionResult>;
  children: (
    form: UseFormReturn<TFieldValues, TContext, TTransformedValues>
  ) => ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const form = useForm<TFieldValues, TContext, TTransformedValues>({
    resolver,
    defaultValues: initialValues,
  });

  useEffect(() => {
    if (open) form.reset(initialValues);
  }, [open, form, initialValues]);

  function handleSubmit(values: TTransformedValues) {
    startTransition(async () => {
      const result = await onSubmit(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (success) toast.success(success);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            noValidate
            className="grid gap-4"
          >
            {children(form)}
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
                {submitLabel}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}