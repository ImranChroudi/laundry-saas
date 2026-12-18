import type { BranchField } from "./types";

/** Fields the current step shows (all of them when editing). */
export function isFieldVisible(
  field: BranchField,
  editing: boolean,
  fields: BranchField[]
) {
  return editing || fields.includes(field);
}
