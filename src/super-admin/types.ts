export type PlanOverview = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  features: string[];
  isActive: boolean;
  sortOrder: number;
};

export type OrganizationOverview = {
  id: string;
  name: string;
  slug: string;
  subscriptionStatus: string;
  planId: string | null;
  planName: string | null;
  /** Effective feature keys for this organization (plan ∩ overrides). */
  enabledFeatures: string[];
  createdAt: string;
  branchCount: number;
  userCount: number;
  orderCount: number;
};

export type UserOverview = {
  id: string;
  fullName: string;
  email: string | null;
  role: string;
  isActive: boolean;
  organizationId: string;
  organizationName: string;
  branchId: string | null;
  branchName: string | null;
  createdAt: string;
  lastLoginAt: string | null;
};

export type SuperAdminOverview = {
  organizations: OrganizationOverview[];
  users: UserOverview[];
  plans: PlanOverview[];
};

export type AdminBillingOrganization = {
  id: string;
  name: string;
  slug: string;
  subscriptionStatus: string;
  phase: "trial" | "active" | "grace" | "blocked";
  dueAt: string | null;
  graceEndsAt: string | null;
  daysLeftInGrace: number | null;
  planId: string | null;
  planName: string | null;
  planPriceMad: number | null;
  planPriceUsd: number | null;
  pendingPlanId: string | null;
  pendingPlanName: string | null;
  pendingEffectiveAt: string | null;
  trialEndsAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  createdAt: string;
};

export type AdminBillingPayment = {
  id: string;
  organizationId: string;
  organizationName: string;
  planId: string;
  planName: string;
  status: "pending" | "completed" | "failed" | "refunded";
  amountMad: number;
  amountUsd: number;
  paypalOrderId: string | null;
  paypalCaptureId: string | null;
  createdAt: string;
  completedAt: string | null;
  failureReason: string | null;
};

export type AdminBillingAuditEntry = {
  id: string;
  organizationId: string | null;
  organizationName: string | null;
  actorRole: string | null;
  action: string;
  createdAt: string;
  metadata: Record<string, unknown>;
};

export type SuperAdminBillingData = {
  organizations: AdminBillingOrganization[];
  payments: AdminBillingPayment[];
  audit: AdminBillingAuditEntry[];
  plans: PlanOverview[];
};
