"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { updatePasswordAction } from "@/actions/auth";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { Dict } from "@/lib/i18n/dictionaries";
import {
  createResetSchema,
  type ResetValues,
} from "@/lib/validators/auth";

type ResetFormValues = ResetValues & { code: string };

export function ResetPasswordForm({
  dict,
  code,
}: {
  dict: Dict;
  code: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const form = useForm<ResetFormValues>({
    resolver: zodResolver(
      createResetSchema(dict).extend({ code: z.string().min(1) })
    ),
    defaultValues: { password: "", confirmPassword: "", code },
  });

  function onSubmit(values: ResetFormValues) {
    setError(null);
    startTransition(async () => {
      const result = await updatePasswordAction(values);
      if ("error" in result) setError(result.error);
      else setDone(true);
    });
  }

  if (done) {
    return (
      <div className="grid gap-4 text-center">
        <CheckCircle2 className="text-primary mx-auto size-8" />
        <p role="status" className="text-sm">
          {dict.reset.success}
        </p>
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">{dict.reset.backToLogin}</Link>
        </Button>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-4">
        <input type="hidden" {...form.register("code")} />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{dict.reset.newPasswordLabel}</FormLabel>
              <FormControl>
                <PasswordInput
                  labels={{
                    show: dict.login.showPassword,
                    hide: dict.login.hidePassword,
                  }}
                  autoComplete="new-password"
                  {...field}
                />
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
              <FormLabel>{dict.reset.confirmPasswordLabel}</FormLabel>
              <FormControl>
                <PasswordInput
                  labels={{
                    show: dict.login.showPassword,
                    hide: dict.login.hidePassword,
                  }}
                  autoComplete="new-password"
                  placeholder={dict.reset.confirmPlaceholder}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {error ? (
          <p role="alert" className="text-destructive text-xs">
            {error}
          </p>
        ) : null}

        <Button type="submit" disabled={pending} className="mt-2 w-full">
          {pending ? <Loader2 className="animate-spin" /> : null}
          {dict.reset.submit}
        </Button>
      </form>
    </Form>
  );
}