"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useForm } from "react-hook-form";

import { loginAction } from "@/actions/auth";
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
import { Input } from "@/components/ui/input";
import type { Dict } from "@/lib/i18n/dictionaries";
import { createLoginSchema, type LoginValues } from "@/lib/validators/auth";

export function LoginForm({ dict }: { dict: Dict }) {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<LoginValues>({
    resolver: zodResolver(createLoginSchema(dict)),
    defaultValues: { email: "", password: "" },
  });

  function onSubmit(values: LoginValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await loginAction(values);
      if (result?.error) setServerError(result.error);
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-4">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{dict.login.emailLabel}</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder={dict.login.emailPlaceholder}
                  dir="ltr"
                  className="text-start"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{dict.login.passwordLabel}</FormLabel>
              <FormControl>
                <PasswordInput
                  labels={{
                    show: dict.login.showPassword,
                    hide: dict.login.hidePassword,
                  }}
                  autoComplete="current-password"
                  placeholder={dict.login.passwordPlaceholder}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {serverError ? (
          <p role="alert" className="text-destructive text-xs">
            {serverError}
          </p>
        ) : null}

        <Button type="submit" disabled={pending} className="mt-2 w-full">
          {pending ? <Loader2 className="animate-spin" /> : null}
          {dict.login.submit}
        </Button>

        <div className="text-center">
          <Link
            href="/forgot-password"
            className="text-muted-foreground text-sm hover:text-foreground hover:underline"
          >
            {dict.login.forgotPassword}
          </Link>
        </div>
      </form>
    </Form>
  );
}