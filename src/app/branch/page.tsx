import { requireBranch } from "@/lib/auth/guard";
import { branchLocalDate } from "@/lib/dates";
import { getEnabledFeatures } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

import { BranchHome } from "./branch-home";

export const dynamic = "force-dynamic";

export default async function BranchHomePage() {
  const [session, dict] = await Promise.all([requireBranch(), getDict()]);
  const features = await getEnabledFeatures(
    session.profile.organization_id,
    session.profile.role
  );

  let todayAttendance: {
    id: string;
    employee_id: string;
    first_login: string;
    last_logout: string | null;
  }[] = [];

  let products: { id: string; name: string; price: number; quantity: number; photo_url: string | null }[] = [];
  if (session.branch) {
    const supabase = await createClient();

    const { data } = await supabase
      .from("attendance")
      .select("id, employee_id, first_login, last_logout")
      .eq("branch_id", session.branch.id)
      .eq("date", branchLocalDate(session.branch.timezone ?? "UTC"));
    todayAttendance = data ?? [];

    const { data: prods } = await supabase
      .from("products")
      .select("id, name, price, quantity, photo_url")
      .eq("branch_id", session.branch.id)
      .eq("is_deleted", false)
      .order("name", { ascending: true });
    products = (prods ?? []).map((p) => ({ ...p, price: Number(p.price) }));
  }

  return (
    <BranchHome
      dict={dict}
      userName={session.profile.full_name || session.user.email || ""}
      userEmail={session.user.email ?? ""}
      branch={session.branch}
      employees={session.employees}
      todayAttendance={todayAttendance}
      products={products}
      features={features}
    />
  );
}