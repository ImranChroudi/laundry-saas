"use client";

import { ArrowRight, CheckCircle2, Lock, SlidersHorizontal, XCircle } from "lucide-react";
import Link from "next/link";

import { FeatureIcon } from "@/components/features/feature-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FEATURE_KEYS } from "@/lib/features";
import type { Dict } from "@/lib/i18n/dictionaries";

export function FeaturesBoard({
  dict,
  planName,
  planFeatures,
  enabled,
  configured,
}: {
  dict: Dict;
  planName: string | null;
  planFeatures: string[];
  enabled: string[];
  configured: boolean;
}) {
  const planFeatureSet = new Set(planFeatures);
  const enabledFeatureSet = new Set(enabled);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold">
            {dict.features.title}
          </h1>
          <p className="text-muted-foreground text-sm">
            {dict.features.description}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={planName ? "success" : "secondary"}
            className="gap-1.5"
          >
            <SlidersHorizontal className="size-3.5" />
            {dict.features.plan}: {planName ?? dict.features.noPlan}
          </Badge>
          <Button asChild>
            <Link href="/admin/upgrade">
              {dict.features.upgradeCta}
              <ArrowRight className="size-4 rtl:rotate-180" />
            </Link>
          </Button>
        </div>
      </div>

      {!configured ? (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
          {dict.features.noPlanHint}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{dict.features.manageTitle}</CardTitle>
          <p className="text-muted-foreground text-sm">
            {dict.features.manageDescription}
          </p>
        </CardHeader>
        <CardContent className="grid gap-2">
          {FEATURE_KEYS.map((key) => {
            const meta = dict.features.catalog[key];
            const included = planFeatureSet.has(key);
            const isEnabled = included && enabledFeatureSet.has(key);
            return (
              <div
                key={key}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"
              >
                <div className="flex items-start gap-3">
                  <span className="bg-muted grid size-9 shrink-0 place-items-center rounded-lg">
                    <FeatureIcon feature={key} className="size-4" />
                  </span>
                  <div className="grid gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {meta.label}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {meta.description}
                    </span>
                    {!included ? (
                      <span className="text-muted-foreground text-xs">
                        {dict.features.upgradeHint}
                      </span>
                    ) : !isEnabled ? (
                      <span className="text-muted-foreground text-xs">
                        {dict.features.disabledHint}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isEnabled ? (
                    <Badge variant="success" className="gap-1 text-[10px]">
                      <CheckCircle2 className="size-3" />
                      {dict.features.available}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 text-[10px]">
                      {included ? (
                        <XCircle className="size-3" />
                      ) : (
                        <Lock className="size-3" />
                      )}
                      {included
                        ? dict.features.disabled
                        : dict.features.unavailable}
                    </Badge>
                  )}
                  {!included ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href="/admin/upgrade">
                        {dict.features.upgradeCta}
                      </Link>
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
