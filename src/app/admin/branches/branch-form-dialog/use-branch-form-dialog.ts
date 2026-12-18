"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { createBranchAction, updateBranchAction } from "@/actions/branches";
import type { Dict } from "@/lib/i18n/dictionaries";
import { parseMapCoords } from "@/lib/maps";
import {
  branchFormSchema,
  type BranchFormValues,
} from "@/lib/validators/branches";

import { CREATE_STEPS, EMPTY_BRANCH_VALUES } from "./constants";
import type { BranchField, BranchRow } from "./types";
import { isFieldVisible } from "./utils";

/**
 * Form state of the create/edit branch dialog: react-hook-form values, the
 * create wizard step, and the submit/create callbacks.
 */
export function useBranchFormDialog({
  dict,
  branch,
  open,
  onOpenChange,
  onCreated,
}: {
  dict: Dict;
  branch: BranchRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
}) {
  const editing = branch !== null;
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const form = useForm<BranchFormValues>({
    resolver: zodResolver(branchFormSchema(dict)),
    defaultValues: EMPTY_BRANCH_VALUES,
  });

  // The active step only exists for creation; editing shows every field once.
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) {
      form.reset(
        editing
          ? {
              id: branch.id,
              name: branch.name,
              email: branch.email,
              phone: branch.phone ?? "",
              address: branch.address ?? "",
              mapUrl: branch.map_url ?? "",
              password: "",
              is_active: branch.is_active,
            }
          : EMPTY_BRANCH_VALUES
      );
    }
  }, [open, branch, editing, form]);

  const mapUrl = form.watch("mapUrl");
  const coords = parseMapCoords(mapUrl);

  const currentStep = CREATE_STEPS[step];
  const isLastStep = editing || step === CREATE_STEPS.length - 1;

  async function goNext() {
    const valid = await form.trigger(currentStep.fields, {
      shouldFocus: true,
    });
    if (valid) setStep((value) => Math.min(value + 1, CREATE_STEPS.length - 1));
  }

  function onSubmit(values: BranchFormValues) {
    startTransition(async () => {
      const result = editing
        ? await updateBranchAction(values)
        : await createBranchAction(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        editing ? dict.branches.updatedSuccess : dict.branches.createdSuccess
      );
      onOpenChange(false);
      router.refresh();
      if (!editing) onCreated?.();
    });
  }

  function handleOpenChange(nextOpen: boolean) {
    // Closing always returns the wizard to its first step for the next open.
    if (!nextOpen) setStep(0);
    onOpenChange(nextOpen);
  }

  const fieldsVisible = (field: BranchField) =>
    isFieldVisible(field, editing, currentStep.fields);

  return {
    form,
    editing,
    pending,
    step,
    setStep,
    currentStep,
    isLastStep,
    mapUrl,
    coords,
    goNext,
    onSubmit,
    handleOpenChange,
    fieldsVisible,
  };
}
