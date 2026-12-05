"use client";

import { Building2, Power, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  setOrganizationActiveAction,
  setOrganizationFeatureAction,
  setOrganizationPlanAction,
} from "../actions";
import { FeatureIcon } from "@/components/features/feature-icon";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FEATURE_KEYS } from "@/lib/features";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { OrganizationOverview, PlanOverview } from "../types";

function isActiveStatus(status: string): boolean {
  return status === "active" || status === "trialing";
}

function statusLabel(dict: Dict, status: string): string {
  switch (status) {
    case "active":
      return dict.organizations.statusActive;
    case "trialing":
      return dict.organizations.statusTrialing;
    case "paused":
      return dict.organizations.statusPaused;
    case "past_due":
      return dict.organizations.statusPastDue;
    case "canceled":
      return dict.organizations.statusCanceled;
    case "unpaid":
      return dict.organizations.statusUnpaid;
    case "incomplete":
      return dict.organizations.statusIncomplete;
    case "incomplete_expired":
      return dict.organizations.statusIncompleteExpired;
    default:
      return status;
  }
}

function statusVariant(
  status: string
): "success" | "warning" | "destructive" | "secondary" {
  if (status === "active") return "success";
  if (status === "trialing" || status === "past_due") return "warning";
  if (status === "paused" || status === "canceled" || status === "unpaid") {
    return "destructive";
  }
  return "secondary";
}

export function OrganizationsPanel({
  dict,
  organizations,
  plans,
  currentOrgId,
}: {
  dict: Dict;
  organizations: OrganizationOverview[];
  plans: PlanOverview[];
  currentOrgId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<OrganizationOverview | null>(null);
  const [targetActive, setTargetActive] = useState(true);
  const [featuresOrg, setFeaturesOrg] = useState<OrganizationOverview | null>(
    null
  );
  const [localFeatures, setLocalFeatures] = useState<Set<string>>(new Set());

  const dateFmt = new Intl.DateTimeFormat(dict.branches.dateLocale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });

  const planById = new Map(plans.map((plan) => [plan.id, plan]));

  function askToggle(organization: OrganizationOverview) {
    setTarget(organization);
    setTargetActive(isActiveStatus(organization.subscriptionStatus));
  }

  function confirmToggle() {
    if (!target) return;
    const nextActive = !targetActive;
    startTransition(async () => {
      const result = await setOrganizationActiveAction({
        id: target.id,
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
      setTarget(null);
      router.refresh();
    });
  }

  function changePlan(organization: OrganizationOverview, planId: string) {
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

  function openFeatures(organization: OrganizationOverview) {
    setFeaturesOrg(organization);
    setLocalFeatures(new Set(organization.enabledFeatures));
  }

  function toggleFeature(featureKey: string, enabled: boolean) {
    if (!featuresOrg) return;
    setLocalFeatures((current) => {
      const next = new Set(current);
      if (enabled) next.add(featureKey);
      else next.delete(featureKey);
      return next;
    });

    startTransition(async () => {
      const result = await setOrganizationFeatureAction({
        organizationId: featuresOrg.id,
        featureKey,
        enabled,
      });
      if (!result.ok) {
        toast.error(result.error);
        setLocalFeatures((current) => {
          const next = new Set(current);
          if (enabled) next.delete(featureKey);
          else next.add(featureKey);
          return next;
        });
        return;
      }
      toast.success(dict.features.saveSuccess);
      router.refresh();
    });
  }

  const activePlanFeatures = featuresOrg
    ? (featuresOrg.planId
        ? (planById.get(featuresOrg.planId)?.features ?? [])
        : [...FEATURE_KEYS])
    : [];
  const canToggleFeatures = !!featuresOrg?.planId && plans.length > 0;

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="size-5" />
              {dict.organizations.title}
            </CardTitle>
            <p className="text-muted-foreground mt-1 text-sm">
              {dict.organizations.description}
            </p>
          </div>
          <Badge variant="secondary">{organizations.length}</Badge>
        </CardHeader>
        <CardContent>
          {organizations.length === 0 ? (
            <p className="text-muted-foreground py-10 text-center text-sm">
              {dict.organizations.empty}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{dict.organizations.name}</TableHead>
                    <TableHead>{dict.plans.name}</TableHead>
                    <TableHead>{dict.organizations.status}</TableHead>
                    <TableHead className="text-center">
                      {dict.organizations.branches}
                    </TableHead>
                    <TableHead className="text-center">
                      {dict.organizations.users}
                    </TableHead>
                    <TableHead className="text-center">
                      {dict.organizations.orders}
                    </TableHead>
                    <TableHead>{dict.organizations.createdAt}</TableHead>
                    <TableHead className="text-end">
                      {dict.branches.actions}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {organizations.map((organization) => {
                    const active = isActiveStatus(
                      organization.subscriptionStatus
                    );
                    const isCurrent = organization.id === currentOrgId;
                    return (
                      <TableRow key={organization.id}>
                        <TableCell>
                          <div className="flex flex-col gap-0.5">
                            <span className="flex items-center gap-2 font-medium">
                              {organization.name}
                              {isCurrent ? (
                                <Badge variant="outline">
                                  {dict.organizations.current}
                                </Badge>
                              ) : null}
                            </span>
                            <span
                              dir="ltr"
                              className="text-muted-foreground text-start text-xs"
                            >
                              {organization.slug}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {plans.length === 0 ? (
                            <span className="text-muted-foreground text-sm">
                              {dict.features.noPlan}
                            </span>
                          ) : (
                            <Select
                              value={organization.planId ?? undefined}
                              onValueChange={(planId) =>
                                changePlan(organization, planId)
                              }
                              disabled={pending}
                            >
                              <SelectTrigger className="h-8 w-40">
                                <SelectValue
                                  placeholder={dict.features.noPlan}
                                />
                              </SelectTrigger>
                              <SelectContent>
                                {plans.map((plan) => (
                                  <SelectItem key={plan.id} value={plan.id}>
                                    {plan.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={statusVariant(
                              organization.subscriptionStatus
                            )}
                          >
                            {statusLabel(dict, organization.subscriptionStatus)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center text-sm tabular-nums">
                          {organization.branchCount}
                        </TableCell>
                        <TableCell className="text-center text-sm tabular-nums">
                          {organization.userCount}
                        </TableCell>
                        <TableCell className="text-center text-sm tabular-nums">
                          {organization.orderCount}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">
                          {dateFmt.format(new Date(organization.createdAt))}
                        </TableCell>
                        <TableCell className="text-end">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openFeatures(organization)}
                              title={dict.plans.manageFeatures}
                            >
                              <SlidersHorizontal className="size-4" />
                              <span className="hidden sm:inline">
                                {dict.plans.manageFeatures}
                              </span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={active ? "outline" : "default"}
                              disabled={pending || (isCurrent && active)}
                              title={
                                isCurrent && active
                                  ? dict.organizations
                                      .cannotDeactivateCurrent
                                  : undefined
                              }
                              onClick={() => askToggle(organization)}
                            >
                              <Power className="size-4" />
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
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {targetActive
                ? dict.organizations.confirmDeactivateTitle
                : dict.organizations.confirmActivateTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {targetActive
                ? dict.organizations.confirmDeactivateDescription
                : dict.organizations.confirmActivateDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {dict.branchHome.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                confirmToggle();
              }}
            >
              {targetActive
                ? dict.organizations.deactivate
                : dict.organizations.activate}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={!!featuresOrg}
        onOpenChange={(open) => {
          if (!open) setFeaturesOrg(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {dict.plans.orgFeaturesTitle}
              {featuresOrg ? ` — ${featuresOrg.name}` : ""}
            </DialogTitle>
            <DialogDescription>
              {dict.plans.orgFeaturesDescription}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            {FEATURE_KEYS.map((key) => {
              const meta = dict.features.catalog[key];
              const included = activePlanFeatures.includes(key);
              const enabled = included && localFeatures.has(key);
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-3 rounded-xl border p-3"
                >
                  <div className="flex items-start gap-3">
                    <span className="bg-muted grid size-8 shrink-0 place-items-center rounded-lg">
                      <FeatureIcon feature={key} className="size-4" />
                    </span>
                    <div className="grid gap-0.5">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        {meta.label}
                        {!included ? (
                          <Badge variant="outline" className="text-[10px]">
                            {dict.features.notIncluded}
                          </Badge>
                        ) : null}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {meta.description}
                      </span>
                    </div>
                  </div>
                  <Switch
                    checked={enabled}
                    disabled={!canToggleFeatures || !included || pending}
                    onCheckedChange={(checked) =>
                      toggleFeature(key, checked)
                    }
                  />
                </div>
              );
            })}
          </div>

          <p className="text-muted-foreground text-xs">
            {dict.plans.planFeaturesHint}
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
