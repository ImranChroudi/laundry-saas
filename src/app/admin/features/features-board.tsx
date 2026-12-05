"use client";

import { Lock, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { setMyFeatureAction } from "@/actions/features";
import { FeatureIcon } from "@/components/features/feature-icon";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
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
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [localEnabled, setLocalEnabled] = useState<Set<string>>(
    () => new Set(enabled)
  );

  const planFeatureSet = new Set(planFeatures);

  function toggle(featureKey: string, nextEnabled: boolean) {
    setLocalEnabled((current) => {
      const next = new Set(current);
      if (nextEnabled) next.add(featureKey);
      else next.delete(featureKey);
      return next;
    });

    startTransition(async () => {
      const result = await setMyFeatureAction({
        featureKey,
        enabled: nextEnabled,
      });
      if (!result.ok) {
        toast.error(result.error);
        setLocalEnabled((current) => {
          const next = new Set(current);
          if (nextEnabled) next.delete(featureKey);
          else next.add(featureKey);
          return next;
        });
        return;
      }
      toast.success(dict.features.saveSuccess);
      router.refresh();
    });
  }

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
        <Badge variant={planName ? "success" : "secondary"} className="gap-1.5">
          <SlidersHorizontal className="size-3.5" />
          {dict.features.plan}: {planName ?? dict.features.noPlan}
        </Badge>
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
            const isEnabled = included && localEnabled.has(key);
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-3 rounded-xl border p-3"
              >
                <div className="flex items-start gap-3">
                  <span className="bg-muted grid size-9 shrink-0 place-items-center rounded-lg">
                    <FeatureIcon feature={key} className="size-4" />
                  </span>
                  <div className="grid gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {meta.label}
                      {included ? (
                        <Badge variant="secondary" className="text-[10px]">
                          {dict.features.included}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="gap-1 text-[10px]">
                          <Lock className="size-3" />
                          {dict.features.notIncluded}
                        </Badge>
                      )}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {meta.description}
                    </span>
                    {!included ? (
                      <span className="text-muted-foreground text-xs">
                        {dict.features.upgradeHint}
                      </span>
                    ) : null}
                  </div>
                </div>
                <Switch
                  checked={isEnabled}
                  disabled={!configured || !included || pending}
                  onCheckedChange={(checked) => toggle(key, checked)}
                />
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
