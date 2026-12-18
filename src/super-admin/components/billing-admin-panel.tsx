"use client";

import {
  AlertTriangle,
  Building2,
  CalendarPlus,
  CreditCard,
  History,
  Loader2,
  Pause,
  Play,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  setOrganizationActiveAction,
  setOrganizationPlanAction,
} from "../actions";
import { extendTrialAction } from "../actions/billing";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { formatMoney, formatUsd } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import type {
  AdminBillingOrganization,
  AdminBillingPayment,
  SuperAdminBillingData,
} from "../types";

const NONE_PLAN = "__none__";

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

function phaseLabel(
  dict: Dict,
  org: AdminBillingOrganization
): string {
  if (org.phase === "blocked" && org.subscriptionStatus === "paused") {
    return dict.billing.statusPaused;
  }
  if (org.phase === "blocked") return dict.billing.statusUnpaid;
  if (org.phase === "grace") return dict.billing.statusPastDue;
  if (org.phase === "trial") return dict.billing.statusTrialing;
  return dict.billing.statusActive;
}

function phaseVariant(
  phase: AdminBillingOrganization["phase"]
): "success" | "info" | "warning" | "destructive" {
  if (phase === "active") return "success";
  if (phase === "trial") return "info";
  if (phase === "grace") return "warning";
  return "destructive";
}

function paymentVariant(
  status: AdminBillingPayment["status"]
): "warning" | "success" | "destructive" | "secondary" {
  if (status === "completed") return "success";
  if (status === "pending") return "warning";
  if (status === "failed") return "destructive";
  return "secondary";
}

function paymentLabel(dict: Dict, status: AdminBillingPayment["status"]): string {
  if (status === "completed") return dict.billing.paymentStatusCompleted;
  if (status === "pending") return dict.billing.paymentStatusPending;
  if (status === "failed") return dict.billing.paymentStatusFailed;
  return dict.billing.paymentStatusRefunded;
}

function isActiveForToggle(org: AdminBillingOrganization): boolean {
  return org.phase !== "blocked" || org.subscriptionStatus !== "paused";
}

export function BillingAdminPanel({
  dict,
  data,
}: {
  dict: Dict;
  data: SuperAdminBillingData;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [toggleTarget, setToggleTarget] =
    useState<AdminBillingOrganization | null>(null);
  const [extendTarget, setExtendTarget] =
    useState<AdminBillingOrganization | null>(null);
  const [extendDays, setExtendDays] = useState(7);

  const completedPayments = data.payments.filter(
    (payment) => payment.status === "completed"
  );
  const graceCount = data.organizations.filter(
    (org) => org.phase === "grace"
  ).length;
  const blockedCount = data.organizations.filter(
    (org) => org.phase === "blocked"
  ).length;
  const activeCount = data.organizations.filter(
    (org) => org.phase === "active" || org.phase === "trial"
  ).length;
  const totalUsd = completedPayments.reduce(
    (sum, payment) => sum + payment.amountUsd,
    0
  );

  function confirmToggle() {
    if (!toggleTarget) return;
    const nextActive = !isActiveForToggle(toggleTarget);
    startTransition(async () => {
      const result = await setOrganizationActiveAction({
        id: toggleTarget.id,
        active: nextActive,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        nextActive
          ? dict.organizations.activateSuccess
          : dict.organizations.deactivateSuccess
      );
      setToggleTarget(null);
      router.refresh();
    });
  }

  function changePlan(organization: AdminBillingOrganization, planId: string) {
    if (planId === NONE_PLAN) return;
    startTransition(async () => {
      const result = await setOrganizationPlanAction({
        organizationId: organization.id,
        planId,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(dict.plans.assignSuccess);
      router.refresh();
    });
  }

  function openExtend(organization: AdminBillingOrganization) {
    setExtendTarget(organization);
    setExtendDays(7);
  }

  function confirmExtend() {
    if (!extendTarget) return;
    startTransition(async () => {
      const result = await extendTrialAction({
        organizationId: extendTarget.id,
        days: extendDays,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        dict.billing.extendTrialSuccess.replace("{days}", String(extendDays))
      );
      setExtendTarget(null);
      router.refresh();
    });
  }

  const stats = [
    {
      key: "active",
      label: dict.billing.statActive,
      value: activeCount,
      icon: Building2,
      className: "bg-success/10 text-success",
    },
    {
      key: "grace",
      label: dict.billing.statGrace,
      value: graceCount,
      icon: AlertTriangle,
      className: "bg-warning/15 text-warning-foreground",
    },
    {
      key: "blocked",
      label: dict.billing.statBlocked,
      value: blockedCount,
      icon: ShieldAlert,
      className: "bg-destructive/10 text-destructive",
    },
    {
      key: "revenue",
      label: dict.billing.statRevenue,
      value: formatUsd(dict, totalUsd),
      icon: CreditCard,
      className: "bg-primary/10 text-primary",
    },
  ];

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="font-heading text-2xl font-bold">
          {dict.billing.adminTitle}
        </h1>
        <p className="text-muted-foreground text-sm">
          {dict.billing.adminDescription}
        </p>
      </div>

      {graceCount > 0 || blockedCount > 0 ? (
        <div
          role="alert"
          className="border-warning/40 bg-warning/12 text-warning-foreground flex items-start gap-3 rounded-xl border p-4"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <p className="text-sm font-medium">
            {dict.billing.overdueAlert
              .replace("{grace}", String(graceCount))
              .replace("{blocked}", String(blockedCount))}
          </p>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(({ key, label, value, icon: Icon, className }) => (
          <Card key={key}>
            <CardContent className="flex items-center gap-3 py-4">
              <span
                className={`grid size-10 shrink-0 place-items-center rounded-xl ${className}`}
              >
                <Icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-muted-foreground text-xs">{label}</p>
                <p className="font-heading truncate text-xl font-bold tabular-nums">
                  {value}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="size-4.5" />
            {dict.billing.subscriptionsTitle}
          </CardTitle>
          <CardDescription>
            {dict.billing.subscriptionsDescription}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.organizations.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              {dict.organizations.empty}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{dict.billing.colOrganization}</TableHead>
                  <TableHead>{dict.billing.colPhase}</TableHead>
                  <TableHead>{dict.billing.colPlan}</TableHead>
                  <TableHead>{dict.billing.colDue}</TableHead>
                  <TableHead>{dict.billing.colGrace}</TableHead>
                  <TableHead>{dict.billing.colPending}</TableHead>
                  <TableHead>{dict.billing.colActions}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.organizations.map((org) => {
                  const active = isActiveForToggle(org);
                  return (
                    <TableRow key={org.id}>
                      <TableCell>
                        <div className="grid gap-0.5">
                          <span className="text-xs font-semibold">
                            {org.name}
                          </span>
                          <span className="text-muted-foreground font-mono text-[11px]">
                            {org.slug}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="grid gap-1">
                          <Badge
                            variant={phaseVariant(org.phase)}
                            className="w-fit"
                          >
                            {phaseLabel(dict, org)}
                          </Badge>
                          {org.phase === "trial" && org.trialEndsAt ? (
                            <span className="text-muted-foreground text-[11px]">
                              {formatDate(dict, org.trialEndsAt)}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="min-w-36">
                        <Select
                          value={org.planId ?? NONE_PLAN}
                          disabled={pending}
                          onValueChange={(value) => changePlan(org, value)}
                        >
                          <SelectTrigger size="sm" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {!org.planId ? (
                              <SelectItem value={NONE_PLAN} disabled>
                                {dict.features.noPlan}
                              </SelectItem>
                            ) : null}
                            {data.plans.map((plan) => (
                              <SelectItem key={plan.id} value={plan.id}>
                                {plan.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {org.planPriceMad != null ? (
                          <span className="text-muted-foreground mt-1 block text-[11px]">
                            {formatMoney(dict, org.planPriceMad)} ·{" "}
                            {formatUsd(dict, org.planPriceUsd ?? 0)}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatDate(dict, org.dueAt)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        <div className="grid gap-0.5">
                          <span>{formatDate(dict, org.graceEndsAt)}</span>
                          {org.phase === "grace" ? (
                            <span className="text-warning-foreground font-medium">
                              {dict.billing.daysLeft.replace(
                                "{days}",
                                String(org.daysLeftInGrace ?? 0)
                              )}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="min-w-36 text-xs">
                        {org.pendingPlanName ? (
                          <div className="grid gap-0.5">
                            <span className="font-medium">
                              {org.pendingPlanName}
                            </span>
                            <span className="text-muted-foreground text-[11px]">
                              {formatDate(dict, org.pendingEffectiveAt)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">
                            {dict.billing.noPendingPlan}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() => openExtend(org)}
                          >
                            <CalendarPlus className="size-3.5" />
                            {dict.billing.extendTrial}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={active ? "outline" : "default"}
                            disabled={pending}
                            onClick={() => setToggleTarget(org)}
                          >
                            {active ? (
                              <Pause className="size-3.5" />
                            ) : (
                              <Play className="size-3.5" />
                            )}
                            {active
                              ? dict.organizations.deactivate
                              : dict.organizations.activate}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="size-4.5" />
            {dict.billing.paymentsTitle}
          </CardTitle>
          <CardDescription>{dict.billing.paymentsDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          {data.payments.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              {dict.billing.noPayments}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{dict.billing.colDate}</TableHead>
                  <TableHead>{dict.billing.colOrganization}</TableHead>
                  <TableHead>{dict.billing.colPlan}</TableHead>
                  <TableHead>{dict.billing.colAmount}</TableHead>
                  <TableHead>{dict.billing.colStatus}</TableHead>
                  <TableHead>{dict.billing.colPaypal}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDateTime(dict, payment.createdAt)}
                    </TableCell>
                    <TableCell className="text-xs font-medium">
                      {payment.organizationName}
                    </TableCell>
                    <TableCell className="text-xs">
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
                      <div className="grid gap-0.5">
                        <span>
                          {payment.paypalOrderId
                            ? payment.paypalOrderId.slice(0, 12)
                            : "—"}
                        </span>
                        {payment.paypalCaptureId ? (
                          <span className="text-success">
                            {payment.paypalCaptureId.slice(0, 12)}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="size-4.5" />
            {dict.billing.auditTitle}
          </CardTitle>
          <CardDescription>{dict.billing.auditDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          {data.audit.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              {dict.billing.noAudit}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{dict.billing.colDate}</TableHead>
                  <TableHead>{dict.billing.colOrganization}</TableHead>
                  <TableHead>{dict.billing.colActor}</TableHead>
                  <TableHead>{dict.billing.colAction}</TableHead>
                  <TableHead>{dict.billing.colMetadata}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.audit.map((entry) => {
                  const metadata = JSON.stringify(entry.metadata);
                  return (
                    <TableRow key={entry.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatDateTime(dict, entry.createdAt)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {entry.organizationName ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {entry.actorRole ?? "—"}
                      </TableCell>
                      <TableCell className="font-mono text-[11px]">
                        {entry.action}
                      </TableCell>
                      <TableCell
                        className="text-muted-foreground max-w-64 truncate font-mono text-[11px]"
                        title={metadata}
                      >
                        {metadata}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={toggleTarget !== null}
        onOpenChange={(open) => {
          if (!open) setToggleTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {toggleTarget && isActiveForToggle(toggleTarget)
                ? dict.organizations.confirmDeactivateTitle
                : dict.organizations.confirmActivateTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {toggleTarget && isActiveForToggle(toggleTarget)
                ? dict.organizations.confirmDeactivateDescription
                : dict.organizations.confirmActivateDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {dict.plans.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                confirmToggle();
              }}
            >
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              {toggleTarget && isActiveForToggle(toggleTarget)
                ? dict.organizations.deactivate
                : dict.organizations.activate}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={extendTarget !== null}
        onOpenChange={(open) => {
          if (!open) setExtendTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarPlus className="size-4.5" />
              {dict.billing.extendTrialTitle}
            </DialogTitle>
            <DialogDescription>
              {dict.billing.extendTrialDescription.replace(
                "{org}",
                extendTarget?.name ?? ""
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <p className="text-sm font-medium">{dict.billing.extendTrialDays}</p>
            <div className="flex flex-wrap gap-2">
              {[7, 14, 30].map((days) => (
                <Button
                  key={days}
                  type="button"
                  size="sm"
                  variant={extendDays === days ? "default" : "outline"}
                  onClick={() => setExtendDays(days)}
                >
                  +{days} {dict.billing.daysUnit}
                </Button>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => setExtendTarget(null)}
            >
              {dict.plans.cancel}
            </Button>
            <Button type="button" disabled={pending} onClick={confirmExtend}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              {dict.billing.extendTrial}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
