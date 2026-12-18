"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";

import { BranchAccessFields } from "./branch-access-fields";
import { BranchActiveField } from "./branch-active-field";
import { BranchDialogFooter } from "./branch-dialog-footer";
import { BranchIdentityFields } from "./branch-identity-fields";
import { BranchLocationFields } from "./branch-location-fields";
import { BranchWizardProgress } from "./branch-wizard-progress";
import type { BranchFormDialogProps } from "./types";
import { useBranchFormDialog } from "./use-branch-form-dialog";

export type { BranchRow } from "./types";

/**
 * Create/edit branch dialog. Creation is a three-step wizard (identity,
 * location, login); editing shows every field in a single form.
 */
export function BranchFormDialog({
  dict,
  branch,
  open,
  onOpenChange,
  onCreated,
}: BranchFormDialogProps) {
  const {
    form,
    editing,
    pending,
    step,
    setStep,
    isLastStep,
    mapUrl,
    coords,
    goNext,
    onSubmit,
    handleOpenChange,
    fieldsVisible,
  } = useBranchFormDialog({ dict, branch, open, onOpenChange, onCreated });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? dict.branches.edit : dict.branches.add}
          </DialogTitle>
          <DialogDescription>{dict.branches.description}</DialogDescription>
        </DialogHeader>

        {!editing ? <BranchWizardProgress dict={dict} step={step} /> : null}

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="grid gap-4"
          >
            {fieldsVisible("name") ? (
              <BranchIdentityFields dict={dict} form={form} />
            ) : null}

            {fieldsVisible("mapUrl") ? (
              <BranchLocationFields
                dict={dict}
                form={form}
                mapUrl={mapUrl}
                coords={coords}
              />
            ) : null}

            {fieldsVisible("email") ? (
              <BranchAccessFields dict={dict} form={form} editing={editing} />
            ) : null}

            {editing ? <BranchActiveField dict={dict} form={form} /> : null}

            <BranchDialogFooter
              dict={dict}
              editing={editing}
              pending={pending}
              step={step}
              isLastStep={isLastStep}
              onBack={() => setStep((value) => Math.max(value - 1, 0))}
              onCancel={() => handleOpenChange(false)}
              onNext={goNext}
            />
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
