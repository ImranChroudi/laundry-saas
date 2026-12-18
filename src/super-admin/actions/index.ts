/**
 * Server actions of the super-admin module.
 *
 * Grouped behind this barrel so route components import a single path and the
 * whole module can later be swapped for a remote service. The individual
 * modules keep their own `"use server"` directive; this file only re-exports
 * them (a `"use server"` file may not export types).
 */
export {
  extendTrialAction,
  type BillingAdminActionResult,
} from "./billing";
export {
  setOrganizationActiveAction,
  type OrganizationActionResult,
} from "./organizations";
export {
  setOrganizationFeatureAction,
  setOrganizationPlanAction,
  upsertPlanAction,
  type PlanActionResult,
} from "./plans";
export {
  createUserAction,
  deleteUserAction,
  listUsersAction,
  requireUsersAccess,
  setUserActiveAction,
  updateUserAction,
  type UserRow,
} from "./users";
