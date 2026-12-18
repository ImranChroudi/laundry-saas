import type { BranchField, BranchStep } from "./types";

/** Create is a wizard: the branch basics, its location, then its login. */
export const CREATE_STEPS: BranchStep[] = [
  { fields: ["name", "phone", "address"], labelKey: "stepIdentity" },
  { fields: ["mapUrl"], labelKey: "stepLocation" },
  { fields: ["email", "password"], labelKey: "stepAccess" },
];

/** Blank form values used for a new branch (initial and reset values). */
export const EMPTY_BRANCH_VALUES = {
  name: "",
  email: "",
  phone: "",
  address: "",
  mapUrl: "",
  password: "",
  id: undefined,
  is_active: true,
};
