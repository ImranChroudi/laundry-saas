/**
 * Public server API of the super-admin module.
 *
 * Everything a Next.js route/page needs lives behind this file, so the module
 * can later be lifted into its own microservice by replacing the
 * implementations here with HTTP calls to that service.
 *
 * Client components are exported from `@/super-admin/components` instead, so
 * that `"use client"` files never pull in the `server-only` data layer.
 */
export { getSuperAdminBillingData } from "./billing-data";
export { getSuperAdminOverview } from "./data";
export { getPlans } from "./plans";
export {
  createUserAction,
  deleteUserAction,
  extendTrialAction,
  listUsersAction,
  requireUsersAccess,
  setOrganizationActiveAction,
  setOrganizationFeatureAction,
  setOrganizationPlanAction,
  setUserActiveAction,
  updateUserAction,
  upsertPlanAction,
  type OrganizationActionResult,
  type PlanActionResult,
  type UserRow,
} from "./actions";
export type {
  OrganizationOverview,
  PlanOverview,
  SuperAdminOverview,
  UserOverview,
} from "./types";
