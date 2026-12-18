"use client";

import { CheckCircle2, UserCheck, UserRoundPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { checkInAction, checkOutAction } from "@/actions/attendance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Dict } from "@/lib/i18n/dictionaries";
import { parseMatricule } from "@/lib/validators/branch-account";

import type {
  ActiveEmployee,
  BranchHomeBranch,
  BranchHomeEmployee,
} from "./types";

/**
 * Check-in / check-out card. Owns the matricule input; the remembered employee
 * stays in the parent so the hero and products react to it.
 */
export function AttendanceCard({
  dict,
  branch,
  employees,
  currentlyActive,
  onActiveChange,
}: {
  dict: Dict;
  branch: NonNullable<BranchHomeBranch>;
  employees: BranchHomeEmployee[];
  currentlyActive: ActiveEmployee | null;
  onActiveChange: (next: ActiveEmployee | null) => void;
}) {
  const d = dict.branchHome;
  const router = useRouter();
  const [matricule, setMatricule] = useState("");
  const [pending, startTransition] = useTransition();

  function submitCheckin(e: React.FormEvent) {
    e.preventDefault();

    const parsed = parseMatricule(dict, matricule);
    if (!parsed) {
      toast.error(d.matriculeInvalid);
      return;
    }

    if (currentlyActive) {
      if (parsed !== currentlyActive.matricule) {
        toast.error(d.matriculeMismatch);
        return;
      }
      const emp = employees.find((e) => e.matricule === parsed && e.is_active);
      if (!emp) {
        toast.error(d.matriculeNotFound);
        return;
      }
      startTransition(async () => {
        const result = await checkOutAction({
          branch_id: branch.id,
          matricule: parsed,
        });
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        onActiveChange(null);
        setMatricule("");
        toast.success(d.checkoutSuccess);
        router.refresh();
      });
      return;
    }

    const emp = employees.find((e) => e.matricule === parsed && e.is_active);
    if (!emp) {
      toast.error(d.matriculeNotFound);
      return;
    }
    startTransition(async () => {
      const result = await checkInAction({
        branch_id: branch.id,
        matricule: emp.matricule,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onActiveChange({ matricule: emp.matricule, name: emp.name });
      setMatricule("");
      toast.success(d.checkinSuccess);
      router.refresh();
    });
  }

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="from-success/10 flex items-center gap-3 border-b bg-gradient-to-br to-transparent p-4">
        <span className="bg-success/10 text-success grid size-10 shrink-0 place-items-center rounded-xl">
          {currentlyActive ? (
            <CheckCircle2 className="size-5" />
          ) : (
            <UserRoundPlus className="size-5" />
          )}
        </span>
        <div className="min-w-0">
          <p className="font-heading font-semibold">
            {currentlyActive ? d.exitTitle : d.enterTitle}
          </p>
          <p className="text-muted-foreground text-xs">
            {currentlyActive ? currentlyActive.name : d.activeEmployeeLabel}
          </p>
        </div>
        <Badge
          variant={currentlyActive ? "success" : "secondary"}
          className="ms-auto"
        >
          {currentlyActive ? d.exit : d.enter}
        </Badge>
      </div>

      <CardContent className="grid gap-3 p-4">
        {currentlyActive ? (
          <div className="bg-success/5 border-success/20 flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
            <UserCheck className="text-success size-4 shrink-0" />
            <span className="font-medium">{currentlyActive.name}</span>
            <span className="text-muted-foreground text-xs">
              · {currentlyActive.matricule}
            </span>
          </div>
        ) : null}

        <form onSubmit={submitCheckin} className="grid gap-2.5">
          <Input
            value={matricule}
            onChange={(e) => setMatricule(e.target.value)}
            placeholder={d.matriculePlaceholder}
            inputMode="numeric"
            maxLength={5}
            dir="ltr"
            className="h-12 text-center text-lg tracking-[0.4em] tabular-nums"
            autoComplete="off"
          />
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            variant={currentlyActive ? "outline" : "success"}
            className="h-11"
          >
            {pending ? (
              <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : currentlyActive ? (
              d.exit
            ) : (
              d.enter
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
