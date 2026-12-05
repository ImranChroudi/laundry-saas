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
