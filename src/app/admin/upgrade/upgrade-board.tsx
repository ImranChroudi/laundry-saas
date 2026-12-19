"use client";

import {
  ArrowRight,
  CalendarClock,
  Check,
  ChevronRight,
  Crown,
  Loader2,
  Sparkles,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  cancelScheduledPlanChangeAction,
  schedulePlanDowngradeAction,
} from "@/actions/billing";
import { PaypalCheckoutButton } from "@/components/billing/paypal-checkout-button";
import { FeatureIcon } from "@/components/features/feature-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "cn";
import { madToUsd } from "@/lib/billing/currency";
import { FEATURE_KEYS } from "@/lib/features";
import { formatMoney, formatUsd } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { PlanOverview } from "@/super-admin/types";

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

/**
 * Self-service plan change:
 *  - upgrade (higher-priced plan) is immediate and paid through PayPal;
 *  - downgrade (lower-priced plan) is scheduled for the end of the current
 *    paid period / trial.
 */
export function UpgradeBoard({
  dict,
  plans,
  clientId,
  sandbox,
  canManage,
  currentPlanId,
  currentPlanName,
  currentPlanPriceMad,
  pendingPlanId,
  pendingPlanName,
  pendingEffectiveAt,
}: {
  dict: Dict;
  plans: PlanOverview[];
  clientId: string | null;
  sandbox: boolean;
  canManage: boolean;
  currentPlanId: string | null;
  currentPlanName: string | null;
  currentPlanPriceMad: number | null;
  pendingPlanId: string | null;
  pendingPlanName: string | null;
  pendingEffectiveAt: string | null;
}) {
  const router = useRouter();
  const [pendingActionPlanId, setPendingActionPlanId] = useState<string | null>(
    null
  );
  const [, startTransition] = useTransition();

  function scheduleDowngrade(planId: string) {
    setPendingActionPlanId(planId);
    startTransition(async () => {
      const result = await schedulePlanDowngradeAction({ planId });
      setPendingActionPlanId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(dict.billing.downgradeScheduledSuccess);
      router.refresh();
    });
  }

  function cancelDowngrade() {
    setPendingActionPlanId("cancel");
    startTransition(async () => {
      const result = await cancelScheduledPlanChangeAction();
      setPendingActionPlanId(null);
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
        <div className="grid gap-1.5">
          <Link
            href="/admin/billing"
            className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm"
          >
            <ChevronRight className="size-4 rtl:rotate-180" />
            {dict.billing.backToBilling}
          </Link>
          <h1 className="font-heading text-2xl font-bold">
            {dict.upgrade.title}
          </h1>
          <p className="text-muted-foreground max-w-2xl text-sm">
            {dict.upgrade.description}
          </p>
        </div>
        <Badge
          variant={currentPlanName ? "success" : "secondary"}
          className="gap-1.5"
        >
          <Sparkles className="size-3.5" />
          {dict.upgrade.currentPlan}: {currentPlanName ?? dict.features.noPlan}
        </Badge>
      </div>

      {pendingPlanName && pendingEffectiveAt ? (
        <div
          role="status"
          className="border-primary/25 bg-primary/5 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <CalendarClock className="text-primary mt-0.5 size-5 shrink-0" />
            <div className="grid gap-0.5 text-sm">
              <p className="font-semibold">
                {dict.billing.pendingPlan}: {pendingPlanName}
              </p>
              <p className="text-muted-foreground text-xs">
                {dict.billing.pendingEffectiveAt}:{" "}
                {formatDate(dict, pendingEffectiveAt)} —{" "}
                {dict.billing.downgradePendingNote}
              </p>
            </div>
          </div>
          {canManage ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pendingActionPlanId !== null}
              onClick={cancelDowngrade}
            >
              {pendingActionPlanId === "cancel" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <XCircle className="size-3.5" />
              )}
              {dict.billing.cancelDowngrade}
            </Button>
          ) : null}
        </div>
      ) : null}

      {plans.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            {dict.upgrade.noPlans}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            const isPendingDowngrade = plan.id === pendingPlanId;
            const isHigher =
              currentPlanPriceMad != null && plan.price > currentPlanPriceMad;
            const isLower =
              currentPlanPriceMad != null && plan.price < currentPlanPriceMad;
            const isSamePrice =
              currentPlanPriceMad != null &&
              !isCurrent &&
              plan.price === currentPlanPriceMad;
            const isBusy = pendingActionPlanId === plan.id;
            const features = FEATURE_KEYS.filter((key) =>
              plan.features.includes(key)
            );
            const priceUsd = madToUsd(plan.price);

            return (
              <Card
                key={plan.id}
                className={cn(
                  "flex flex-col",
                  isCurrent && "ring-primary ring-2"
                )}
              >
                <CardContent className="flex flex-1 flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="grid gap-1">
                      <h2 className="font-heading text-lg font-bold">
                        {plan.name}
                      </h2>
                      {plan.description ? (
                        <p className="text-muted-foreground text-xs leading-relaxed">
                          {plan.description}
                        </p>
                      ) : null}
                    </div>
                    {isCurrent ? (
                      <Badge variant="success" className="gap-1">
                        <Crown className="size-3" />
                        {dict.upgrade.currentBadge}
                      </Badge>
                    ) : isPendingDowngrade ? (
                      <Badge variant="info" className="gap-1">
                        <CalendarClock className="size-3" />
                        {dict.billing.scheduledBadge}
                      </Badge>
                    ) : null}
                  </div>

                  <div className="grid gap-0.5">
                    <div className="flex items-end gap-1.5">
                      <span className="font-heading text-3xl font-extrabold">
                        {formatMoney(dict, plan.price)}
                      </span>
                      <span className="text-muted-foreground pb-1 text-xs font-semibold">
                        {dict.upgrade.perMonth}
                      </span>
                    </div>
                    <span className="text-muted-foreground text-xs">
                      {formatUsd(dict, priceUsd)} · {dict.billing.chargeNote}
                    </span>
                  </div>

                  <div className="grid gap-2">
                    <p className="text-xs font-medium">
                      {dict.upgrade.planFeatures}
                    </p>
                    <ul className="grid gap-1.5">
                      {features.map((key) => (
                        <li
                          key={key}
                          className="flex items-center gap-2 text-sm"
                        >
                          <span className="bg-success/12 text-success grid size-5 shrink-0 place-items-center rounded-full">
                            <Check className="size-3" strokeWidth={3} />
                          </span>
                          <FeatureIcon
                            feature={key}
                            className="text-muted-foreground size-3.5"
                          />
                          <span>{dict.features.catalog[key].label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-auto grid gap-2 pt-2">
                    {isCurrent ? (
                      <Button variant="outline" disabled className="w-full">
                        {dict.upgrade.currentBadge}
                      </Button>
                    ) : !canManage ? (
                      <p className="text-muted-foreground text-center text-xs">
                        {dict.billing.viewOnly}
                      </p>
                    ) : isHigher ? (
                      <>
                        <PaypalCheckoutButton
                          dict={dict}
                          clientId={clientId}
                          sandbox={sandbox}
                          planId={plan.id}
                          amountUsd={priceUsd}
                          planName={plan.name}
                        />
                        <p className="text-muted-foreground text-center text-[11px] leading-relaxed">
                          {dict.upgrade.upgradeHint.replace(
                            "{amount}",
                            formatUsd(dict, priceUsd)
                          )}
                        </p>
                      </>
                    ) : isLower ? (
                      <>
                        <Button
                          variant="outline"
                          className="w-full"
                          disabled={
                            pendingActionPlanId !== null || isPendingDowngrade
                          }
                          onClick={() => scheduleDowngrade(plan.id)}
                        >
                          {isBusy ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <CalendarClock className="size-4" />
                          )}
                          {isPendingDowngrade
                            ? dict.billing.scheduledBadge
                            : dict.billing.downgrade}
                          {!isBusy && !isPendingDowngrade ? (
                            <ArrowRight className="size-4 rtl:rotate-180" />
                          ) : null}
                        </Button>
                        <p className="text-muted-foreground text-center text-[11px] leading-relaxed">
                          {dict.upgrade.downgradeHint.replace(
                            "{date}",
                            formatDate(dict, pendingEffectiveAt)
                          )}
                        </p>
                      </>
                    ) : (
                      <Button variant="outline" disabled className="w-full">
                        {isSamePrice
                          ? dict.billing.samePriceUnavailable
                          : dict.upgrade.choosePlan}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <p className="text-muted-foreground text-center text-xs">
        {dict.upgrade.requestHint}
      </p>
    </div>
  );
}
