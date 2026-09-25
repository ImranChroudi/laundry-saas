"use client";

import { useEffect, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { resendAction, signOutAction, verifyAction } from "@/actions/auth";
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
import { createCodeSchema, type CodeValues } from "@/lib/validators/auth";

const COOLDOWN_S = 60;

export function VerifyForm({ dict }: { dict: Dict }) {
  const [pending, startTransition] = useTransition();
  const [backPending, startBack] = useTransition();
  const [resendPending, startResend] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [countdown, setCountdown] = useState(COOLDOWN_S);

  const form = useForm<CodeValues>({
    resolver: zodResolver(createCodeSchema(dict)),
    defaultValues: { code: "" },
  });

  useEffect(() => {
    const id = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, []);

  function onSubmit(values: CodeValues) {
    setError(null);
    startTransition(async () => {
      const result = await verifyAction(values);
      if (result) setError(result.error);
    });
  }

  function onResend() {
    setError(null);
    setResent(false);
    startResend(async () => {
      const result = await resendAction();
      if ("error" in result) {
        setError(result.error);
      } else {
        setResent(true);
        setCountdown(COOLDOWN_S);
      }
    });
  }

  const resendDisabled = countdown > 0 || resendPending;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-4">
        <FormField
          control={form.control}
          name="code"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{dict.verify.codeLabel}</FormLabel>
              <FormControl>
                <Input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  dir="ltr"
                  className="text-center text-lg tracking-widest"
                  {...field}
                  onChange={(e) =>
                    field.onChange(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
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
        {resent ? (
          <p className="text-muted-foreground text-xs">{dict.verify.resent}</p>
        ) : null}

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? <Loader2 className="animate-spin" /> : null}
          {dict.verify.submit}
        </Button>

        <div className="flex items-center justify-between text-sm">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={resendDisabled}
            onClick={onResend}
          >
            {resendPending ? <Loader2 className="animate-spin" /> : null}
            {countdown > 0
              ? `${dict.verify.resendIn} ${countdown}s`
              : dict.verify.resend}
          </Button>
          {/* The caller still has a pending 2FA session: a plain link to
              /login would bounce straight back here (redirectIfAuthenticated
              sends "pending" users to /verify). Sign out first. */}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground hover:underline"
            disabled={backPending}
            onClick={() => startBack(() => signOutAction())}
          >
            {backPending ? <Loader2 className="animate-spin" /> : null}
            {dict.verify.backToLogin}
          </Button>
        </div>
      </form>
    </Form>
  );
}