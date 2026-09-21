"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useForm } from "react-hook-form";

import { forgotPasswordAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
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
import { createForgotSchema, type ForgotValues } from "@/lib/validators/auth";

export function ForgotPasswordForm({ dict }: { dict: Dict }) {
  const [pending, startTransition] = useTransition();
  const [sent, setSent] = useState(false);

  const form = useForm<ForgotValues>({
    resolver: zodResolver(createForgotSchema(dict)),
    defaultValues: { email: "" },
  });

  function onSubmit(values: ForgotValues) {
    startTransition(async () => {
      await forgotPasswordAction(values);
      setSent(true); // always show the generic confirmation (no enumeration)
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-4">
        {sent ? (
          <p role="status" className="text-muted-foreground rounded-lg bg-muted p-3 text-sm">
            {dict.forgot.success}
          </p>
        ) : (
          <>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.forgot.emailLabel}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      placeholder={dict.forgot.emailPlaceholder}
                      dir="ltr"
                      className="text-start"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button type="submit" disabled={pending} className="mt-2 w-full">
              {pending ? <Loader2 className="animate-spin" /> : null}
              {dict.forgot.submit}
            </Button>
          </>
        )}

        <div className="text-center">
          <Link
            href="/login"
            className="text-muted-foreground text-sm hover:text-foreground hover:underline"
          >
            {dict.forgot.backToLogin}
          </Link>
        </div>
      </form>
    </Form>
  );
}