"use client";

import { Layers, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { FeatureChecklist } from "@/components/features/feature-checklist";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

import { upsertPlanAction } from "../actions";
import type { PlanOverview } from "../types";

type Draft = {
  id?: string;
  name: string;
  description: string;
  price: string;
  currency: string;
  features: string[];
  isActive: boolean;
  sortOrder: string;
};

function emptyDraft(nextSortOrder: number): Draft {
  return {
    name: "",
    description: "",
    price: "0",
    currency: "MAD",
    features: [],
    isActive: true,
    sortOrder: String(nextSortOrder),
  };
}

function toDraft(plan: PlanOverview): Draft {
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description ?? "",
    price: String(plan.price),
    currency: plan.currency,
    features: plan.features,
    isActive: plan.isActive,
    sortOrder: String(plan.sortOrder),
  };
}

export function PlansPanel({
  dict,
  plans,
}: {
  dict: Dict;
  plans: PlanOverview[];
}) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(plans.length + 1));
  const [saving, startTransition] = useTransition();

  function openNew() {
    setDraft(emptyDraft(plans.length + 1));
    setFormOpen(true);
  }

  function openEdit(plan: PlanOverview) {
    setDraft(toDraft(plan));
    setFormOpen(true);
  }

  function save() {
    startTransition(async () => {
      const result = await upsertPlanAction({
        id: draft.id,
        name: draft.name,
        description: draft.description.trim() || null,
        price: Number(draft.price) || 0,
        currency: draft.currency.trim() || "MAD",
        features: draft.features,
        isActive: draft.isActive,
        sortOrder: Number(draft.sortOrder) || 0,
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        draft.id ? dict.plans.updateSuccess : dict.plans.createSuccess
      );
      setFormOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Layers className="size-5" />
              {dict.plans.title}
            </CardTitle>
            <p className="text-muted-foreground mt-1 text-sm">
              {dict.plans.description}
            </p>
          </div>
          <Button onClick={openNew}>
            <Plus />
            {dict.plans.newPlan}
          </Button>
        </CardHeader>
        <CardContent>
          {plans.length === 0 ? (
            <p className="text-muted-foreground py-10 text-center text-sm">
              {dict.plans.empty}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{dict.plans.name}</TableHead>
                    <TableHead>{dict.plans.price}</TableHead>
                    <TableHead>{dict.plans.features}</TableHead>
                    <TableHead>{dict.plans.active}</TableHead>
                    <TableHead className="text-end">
                      {dict.branches.actions}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {plans.map((plan) => (
                    <TableRow key={plan.id}>
                      <TableCell>
                        <div className="grid gap-0.5">
                          <span className="font-medium">{plan.name}</span>
                          {plan.description ? (
                            <span className="text-muted-foreground text-xs">
                              {plan.description}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatMoney(dict, plan.price)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {plan.features.length} {dict.plans.featureCount}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={plan.isActive ? "success" : "secondary"}>
                          {plan.isActive
                            ? dict.plans.active
                            : dict.plans.inactive}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(plan)}
                          title={dict.plans.editPlan}
                        >
                          <Pencil />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {draft.id ? dict.plans.editPlan : dict.plans.newPlan}
            </DialogTitle>
            <DialogDescription>{dict.plans.description}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="plan-name">{dict.plans.name}</Label>
              <Input
                id="plan-name"
                value={draft.name}
                placeholder={dict.plans.namePlaceholder}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="plan-description">
                {dict.plans.descriptionLabel}
              </Label>
              <Textarea
                id="plan-description"
                value={draft.description}
                placeholder={dict.plans.descriptionPlaceholder}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-2">
                <Label htmlFor="plan-price">{dict.plans.price}</Label>
                <Input
                  id="plan-price"
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.price}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      price: event.target.value,
                    }))
                  }
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="plan-currency">{dict.plans.currency}</Label>
                <Input
                  id="plan-currency"
                  value={draft.currency}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      currency: event.target.value,
                    }))
                  }
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="plan-order">{dict.plans.sortOrder}</Label>
                <Input
                  id="plan-order"
                  type="number"
                  min={0}
                  value={draft.sortOrder}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      sortOrder: event.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border p-3">
              <div className="grid gap-0.5">
                <span className="text-sm font-medium">{dict.plans.active}</span>
                <span className="text-muted-foreground text-xs">
                  {dict.plans.description}
                </span>
              </div>
              <Switch
                checked={draft.isActive}
                onCheckedChange={(checked) =>
                  setDraft((current) => ({ ...current, isActive: checked }))
                }
              />
            </div>

            <div className="grid gap-2">
              <Label>{dict.plans.chooseFeatures}</Label>
              <FeatureChecklist
                dict={dict}
                value={draft.features}
                onChange={(features) =>
                  setDraft((current) => ({ ...current, features }))
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setFormOpen(false)}
              disabled={saving}
            >
              {dict.plans.cancel}
            </Button>
            <Button onClick={save} disabled={saving || !draft.name.trim()}>
              {dict.plans.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
