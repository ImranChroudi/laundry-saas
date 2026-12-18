"use client";

import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import type { Dict } from "@/lib/i18n/dictionaries";

/** Cancel / Back on one side, Next / Save on the other. */
export function BranchDialogFooter({
  dict,
  editing,
  pending,
  step,
  isLastStep,
  onBack,
  onCancel,
  onNext,
}: {
  dict: Dict;
  editing: boolean;
  pending: boolean;
  step: number;
  isLastStep: boolean;
  onBack: () => void;
  onCancel: () => void;
  onNext: () => void;
}) {
  return (
    <DialogFooter className="gap-2 sm:gap-0">
      {step > 0 && !editing ? (
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={pending}
        >
          {dict.branches.prev}
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={pending}
        >
          {dict.branches.cancel}
        </Button>
      )}

      {isLastStep ? (
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          {editing ? dict.branches.save : dict.branches.create}
        </Button>
      ) : (
        <Button type="button" onClick={onNext}>
          {dict.branches.next}
        </Button>
      )}
    </DialogFooter>
  );
}
