"use client";

import { AccountStep } from "./account-step";
import { OnboardingFormFooter } from "./form-footer";
import { OrganizationStep } from "./organization-step";
import { PlanStep } from "./plan-step";
import { OnboardingStepProgress } from "./step-progress";
import type { CreateOrganizationFormProps } from "./types";
import { useCreateOrganizationForm } from "./use-create-organization-form";

export type { CreateOrganizationFormProps } from "./types";

/**
 * Organization onboarding form, split into steps so a new admin fills one
 * concern at a time: identity, then the organization, then the plan.
 */
export function CreateOrganizationForm(props: CreateOrganizationFormProps) {
  const { dict, email, plans } = props;
  const {
    steps,
    step,
    currentStep,
    isLastStep,
    pending,
    fullName,
    organizationName,
    slug,
    planId,
    error,
    setFullName,
    setPlanId,
    handleOrganizationName,
    handleSlug,
    goNext,
    goBack,
    handleSubmit,
  } = useCreateOrganizationForm(props);

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <OnboardingStepProgress dict={dict} steps={steps} step={step} />

      {currentStep === "account" ? (
        <AccountStep
          dict={dict}
          fullName={fullName}
          email={email}
          pending={pending}
          onFullNameChange={setFullName}
        />
      ) : null}

      {currentStep === "organization" ? (
        <OrganizationStep
          dict={dict}
          organizationName={organizationName}
          slug={slug}
          pending={pending}
          onOrganizationNameChange={handleOrganizationName}
          onSlugChange={handleSlug}
        />
      ) : null}

      {currentStep === "plan" ? (
        <PlanStep
          dict={dict}
          plans={plans}
          planId={planId}
          pending={pending}
          onSelect={setPlanId}
        />
      ) : null}

      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}

      <OnboardingFormFooter
        dict={dict}
        pending={pending}
        step={step}
        isLastStep={isLastStep}
        onBack={goBack}
        onNext={goNext}
      />
    </form>
  );
}
