"use client";

import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  History,
  Loader2,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { cancelScheduledPlanChangeAction } from "@/actions/billing";
import { PaypalCheckoutButton } from "@/components/billing/paypal-checkout-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { BillingPhase } from "@/lib/billing/state";
import { formatMoney, formatUsd } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

export type BillingPlanView = {
  id: string;
  name: string;
  description: string | null;
  priceMad: number;
  priceUsd: number;
};

export type BillingPaymentView = {
  id: string;
  planName: string;
  status: "pending" | "completed" | "failed" | "refunded";
  amountMad: number;
  amountUsd: number;
  createdAt: string;
  completedAt: string | null;
  failureReason: string | null;
};

function formatDate(dict: Dict, iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(dict.branches.dateLocale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function formatDateTime(dict: Dict, iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(dict.branches.dateLocale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

function phaseVariant(
  phase: BillingPhase
): "success" | "info" | "warning" | "destructive" {
  if (phase === "active") return "success";
  if (phase === "trial") return "info";
  if (phase === "grace") return "warning";
  return "destructive";
}

function phaseLabel(dict: Dict, phase: BillingPhase, storedStatus: string): string {
  if (phase === "blocked" && storedStatus === "paused") {
    return dict.billing.statusPaused;
  }
  if (phase === "blocked") return dict.billing.statusUnpaid;
  if (phase === "grace") return dict.billing.statusPastDue;
  if (phase === "trial") return dict.billing.statusTrialing;
  return dict.billing.statusActive;
}

function paymentVariant(
  status: BillingPaymentView["status"]
): "warning" | "success" | "destructive" | "secondary" {
  if (status === "completed") return "success";
  if (status === "pending") return "warning";
  if (status === "failed") return "destructive";
  return "secondary";
}

function paymentLabel(
  dict: Dict,
  status: BillingPaymentView["status"]
): string {
  if (status === "completed") return dict.billing.paymentStatusCompleted;
  if (status === "pending") return dict.billing.paymentStatusPending;
  if (status === "failed") return dict.billing.paymentStatusFailed;
  return dict.billing.paymentStatusRefunded;
}

export function BillingBoard({
  dict,
  clientId,
  sandbox,
  canPay,
  storedStatus,
  phase,
  dueAt,
  graceEndsAt,
  daysLeftInGrace,
  plan,
  pendingPlan,
  pendingEffectiveAt,
  trialEndsAt,
  periodStart,
  periodEnd,
  payments,
  duePlan,
}: {
  dict: Dict;
  clientId: string | null;
  sandbox: boolean;
  canPay: boolean;
  storedStatus: string;
  phase: BillingPhase;
  dueAt: string | null;
  graceEndsAt: string | null;
  daysLeftInGrace: number | null;
  plan: BillingPlanView | null;
  pendingPlan: BillingPlanView | null;
  pendingEffectiveAt: string | null;
  trialEndsAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  payments: BillingPaymentView[];
  duePlan: BillingPlanView | null;
}) {
  const router = useRouter();
  const [cancelling, startTransition] = useTransition();
  const payable = phase === "grace" || phase === "blocked";

  function cancelPendingDowngrade() {
    startTransition(async () => {
      const result = await cancelScheduledPlanChangeAction();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(dict.billing.downgradeCancelledSuccess);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid gap-1">
          <h1 className="font-heading text-2xl font-bold">
            {dict.billing.title}
          </h1>
          <p className="text-muted-foreground max-w-2xl text-sm">
            {dict.billing.description}
          </p>
        </div>
        <Badge variant={phaseVariant(phase)} className="h-6 gap-1.5 px-2.5">
          {phase === "grace" ? <AlertTriangle className="size-3.5" /> : null}
          {phase === "blocked" ? <ShieldAlert className="size-3.5" /> : null}
          {phase === "active" ? <CheckCircle2 className="size-3.5" /> : null}
          {phase === "trial" ? <Sparkles className="size-3.5" /> : null}
          {phaseLabel(dict, phase, storedStatus)}
        </Badge>
      </div>

      {phase === "blocked" ? (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/8 text-destructive flex items-start gap-3 rounded-xl border p-4"
        >
          <ShieldAlert className="mt-0.5 size-5 shrink-0" />
          <div className="grid gap-1">
            <p className="text-sm font-semibold">{dict.billing.blockedTitle}</p>
            <p className="text-xs leading-relaxed">
              {dict.billing.blockedDescription}
            </p>
          </div>
        </div>
      ) : null}

      {phase === "grace" ? (
        <div
          role="alert"
          className="border-warning/40 bg-warning/12 text-warning-foreground flex items-start gap-3 rounded-xl border p-4"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div className="grid gap-1">
            <p className="text-sm font-semibold">{dict.billing.graceTitle}</p>
            <p className="text-xs leading-relaxed">
              {dict.billing.graceDescription
                .replace("{days}", String(daysLeftInGrace ?? 0))
                .replace("{due}", formatDate(dict, dueAt))}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="size-4.5 text-primary" />
              {dict.billing.currentPlan}
            </CardTitle>
            <CardDescription>{dict.billing.chargeCurrencyNote}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {plan ? (
              <>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="grid gap-1">
                    <p className="font-heading text-xl font-bold">
                      {plan.name}
                    </p>
                    {plan.description ? (
                      <p className="text-muted-foreground text-xs">
                        {plan.description}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-end gap-2">
                    <span className="font-heading text-2xl font-extrabold">
                      {formatMoney(dict, plan.priceMad)}
                    </span>
                    <span className="text-muted-foreground pb-1 text-xs">
                      {dict.upgrade.perMonth}
                    </span>
                    <span className="text-muted-foreground pb-1 text-xs">
                      · {formatUsd(dict, plan.priceUsd)}
                    </span>
                  </div>
                </div>

                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="bg-muted/40 grid gap-0.5 rounded-lg p-3">
                    <dt className="text-muted-foreground text-xs">
                      {dict.billing.nextPaymentDue}
                    </dt>
                    <dd className="font-semibold">{formatDate(dict, dueAt)}</dd>
                  </div>
                  <div className="bg-muted/40 grid gap-0.5 rounded-lg p-3">
                    <dt className="text-muted-foreground text-xs">
                      {dict.billing.graceEndsAt}
                    </dt>
                    <dd className="font-semibold">
                      {formatDate(dict, graceEndsAt)}
                    </dd>
                  </div>
                  <div className="bg-muted/40 grid gap-0.5 rounded-lg p-3">
                    <dt className="text-muted-foreground text-xs">
                      {dict.billing.periodStart}
                    </dt>
                    <dd className="font-semibold">
                      {formatDate(dict, periodStart)}
                    </dd>
                  </div>
                  <div className="bg-muted/40 grid gap-0.5 rounded-lg p-3">
                    <dt className="text-muted-foreground text-xs">
                      {dict.billing.periodEnd}
                    </dt>
                    <dd className="font-semibold">
                      {formatDate(dict, periodEnd)}
                    </dd>
                  </div>
                  {phase === "trial" ? (
                    <div className="bg-muted/40 grid gap-0.5 rounded-lg p-3 sm:col-span-2">
                      <dt className="text-muted-foreground text-xs">
                        {dict.billing.trialEndsAt}
                      </dt>
                      <dd className="font-semibold">
                        {formatDate(dict, trialEndsAt)}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">
                {dict.features.noPlan}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="size-4.5 text-primary" />
              {payable ? dict.billing.payNowTitle : dict.billing.planStatusTitle}
            </CardTitle>
            <CardDescription>
              {payable
                ? dict.billing.renewDescription
                    .replace("{plan}", duePlan?.name ?? dict.features.noPlan)
                    .replace(
                      "{amount}",
                      duePlan ? formatUsd(dict, duePlan.priceUsd) : ""
                    )
                : dict.billing.paymentNotDue.replace(
                    "{date}",
                    formatDate(dict, dueAt)
                  )}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {payable ? (
              canPay ? (
                <>
                  <PaypalCheckoutButton
                    dict={dict}
                    clientId={clientId}
                    sandbox={sandbox}
                    amountUsd={duePlan?.priceUsd}
                    planName={duePlan?.name}
                  />
                  <p className="text-muted-foreground text-[11px] leading-relaxed">
                    {dict.billing.paypalHint}
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground text-sm">
                  {dict.billing.viewOnly}
                </p>
              )
            ) : (
              <div className="bg-success/10 text-success flex items-start gap-2 rounded-lg p-3 text-sm">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                <span>
                  {dict.billing.noPaymentDueNow.replace(
                    "{date}",
                    formatDate(dict, dueAt)
                  )}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {pendingPlan ? (
        <Card>
          <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CalendarClock className="text-primary mt-0.5 size-5 shrink-0" />
              <div className="grid gap-0.5">
                <p className="text-sm font-semibold">
                  {dict.billing.pendingPlan}: {pendingPlan.name}
                </p>
                <p className="text-muted-foreground text-xs">
                  {dict.billing.pendingEffectiveAt}:{" "}
                  {formatDateTime(dict, pendingEffectiveAt)} ·{" "}
                  {formatMoney(dict, pendingPlan.priceMad)}
                  {dict.upgrade.perMonth}
                </p>
              </div>
            </div>
            {canPay ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cancelling}
                onClick={cancelPendingDowngrade}
              >
                {cancelling ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <XCircle className="size-3.5" />
                )}
                {dict.billing.cancelDowngrade}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="size-4.5 text-primary" />
            {dict.billing.historyTitle}
          </CardTitle>
          <CardDescription>{dict.billing.historyDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              {dict.billing.historyEmpty}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{dict.billing.colDate}</TableHead>
                  <TableHead>{dict.billing.colPlan}</TableHead>
                  <TableHead>{dict.billing.colAmount}</TableHead>
                  <TableHead>{dict.billing.colStatus}</TableHead>
                  <TableHead>{dict.billing.colReference}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDateTime(dict, payment.createdAt)}
                    </TableCell>
                    <TableCell className="text-xs font-medium">
                      {payment.planName}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      <span className="font-semibold">
                        {formatUsd(dict, payment.amountUsd)}
                      </span>
                      <span className="text-muted-foreground block text-[11px]">
                        {formatMoney(dict, payment.amountMad)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="grid gap-1">
                        <Badge
                          variant={paymentVariant(payment.status)}
                          className="w-fit"
                        >
                          {paymentLabel(dict, payment.status)}
                        </Badge>
                        {payment.failureReason ? (
                          <span className="text-muted-foreground max-w-40 truncate text-[11px]">
                            {payment.failureReason}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground font-mono text-[11px]">
                      {payment.id.slice(0, 8)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
