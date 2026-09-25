import { requireBranch } from "@/lib/auth/guard";
import { branchLocalDate } from "@/lib/dates";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";

import { BranchHome } from "./branch-home";

export const dynamic = "force-dynamic";

export default async function BranchHomePage() {
  const [session, dict] = await Promise.all([requireBranch(), getDict()]);
  console.log(session);

  let todayAttendance: {
    id: string;
    employee_id: string;
    first_login: string;
    last_logout: string | null;
  }[] = [];

  if (session.branch) {
    const supabase = await createClient();

    const { data } = await supabase
      .from("attendance")
      .select("id, employee_id, first_login, last_logout")
      .eq("branch_id", session.branch.id)
      .eq("date", branchLocalDate(session.branch.timezone ?? "UTC"));
    todayAttendance = data ?? [];
  }

  return (
    <BranchHome
      dict={dict}
      userName={session.profile.full_name || session.user.email || ""}
      userEmail={session.user.email ?? ""}
      branch={session.branch}
      employees={session.employees}
      todayAttendance={todayAttendance}
    />
  );
}