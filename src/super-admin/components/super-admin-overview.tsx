import { OrganizationsPanel } from "./organizations-panel";
import { UsersOverview } from "./users-overview";
import type { Dict } from "@/lib/i18n/dictionaries";
import type {
  OrganizationOverview,
  PlanOverview,
  UserOverview,
} from "../types";

/**
 * Cross-tenant sections shown on the super admin dashboard: every
 * organization (with an activate/deactivate control) and every user.
 */
export function SuperAdminOverview({
  dict,
  organizations,
  users,
  plans,
  currentOrgId,
}: {
  dict: Dict;
  organizations: OrganizationOverview[];
  users: UserOverview[];
  plans: PlanOverview[];
  currentOrgId: string;
}) {
  return (
    <div className="grid gap-6">
      <OrganizationsPanel
        dict={dict}
        organizations={organizations}
        plans={plans}
        currentOrgId={currentOrgId}
      />
      <UsersOverview dict={dict} users={users} />
    </div>
  );
}
