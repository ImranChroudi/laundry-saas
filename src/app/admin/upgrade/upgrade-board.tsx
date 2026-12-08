"use client";

import {
  ArrowRight,
  Check,
  ChevronRight,
  Crown,
  Loader2,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { requestPlanUpgradeAction } from "@/actions/upgrade";
import { FeatureIcon } from "@/components/features/feature-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "cn";
import { FEATURE_KEYS } from "@/lib/features";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { PlanOverview } from "@/super-admin/types";

export function UpgradeBoard({
  dict,
  plans,
  currentPlanId,
  currentPlanName,
}: {
  dict: Dict;
  plans: PlanOverview[];
  currentPlanId: string | null;
  currentPlanName: string | null;
}) {
  const [pendingPlanId, setPendingPlanId] = useState<string | null>(null);
  const [requested, setRequested] = useState<Set<string>>(() => new Set());
  const [, startTransition] = useTransition();

  function requestUpgrade(planId: string) {
    setPendingPlanId(planId);
    startTransition(async () => {
      const result = await requestPlanUpgradeAction({ planId });
      setPendingPlanId(null);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      setRequested((current) => new Set(current).add(planId));
      toast.success(dict.upgrade.requestSuccess);
    });
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid gap-1.5">
          <Link
            href="/admin/features"
            className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm"
          >
            <ChevronRight className="size-4 rtl:rotate-180" />
            {dict.upgrade.backToFeatures}
          </Link>
          <h1 className="font-heading text-2xl font-bold">
            {dict.upgrade.title}
          </h1>
          <p className="text-muted-foreground max-w-2xl text-sm">
            {dict.upgrade.description}
          </p>
        </div>
        <Badge variant={currentPlanName ? "success" : "secondary"} className="gap-1.5">
          <Sparkles className="size-3.5" />
          {dict.upgrade.currentPlan}: {currentPlanName ?? dict.features.noPlan}
        </Badge>
      </div>

      {plans.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {dict.upgrade.noPlans}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            const isRequested = requested.has(plan.id);
            const isPending = pendingPlanId === plan.id;
            const features = FEATURE_KEYS.filter((key) =>
              plan.features.includes(key)
            );

            return (
              <Card
                key={plan.id}
                className={cn(
                  "flex flex-col",
                  isCurrent && "ring-2 ring-primary/60"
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
                    ) : null}
                  </div>

                  <div className="flex items-end gap-1.5">
                    <span className="font-heading text-3xl font-extrabold">
                      {formatMoney(dict, plan.price)}
                    </span>
                    <span className="text-muted-foreground pb-1 text-xs font-semibold">
                      {dict.upgrade.perMonth}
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
                          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-success/12 text-success">
                            <Check className="size-3" strokeWidth={3} />
                          </span>
                          <FeatureIcon feature={key} className="size-3.5 text-muted-foreground" />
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
                    ) : isRequested ? (
                      <Button variant="secondary" disabled className="w-full">
                        <Check className="size-4" />
                        {dict.upgrade.requested}
                      </Button>
                    ) : (
                      <Button
                        className="w-full"
                        disabled={pendingPlanId !== null}
                        onClick={() => requestUpgrade(plan.id)}
                      >
                        {isPending ? <Loader2 className="animate-spin" /> : null}
                        {dict.upgrade.choosePlan}
                        {!isPending ? (
                          <ArrowRight className="size-4 rtl:rotate-180" />
                        ) : null}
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
