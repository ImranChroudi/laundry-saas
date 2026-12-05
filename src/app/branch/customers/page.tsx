import type { Metadata } from "next";

import { requireBranch } from "@/lib/auth/guard";
import { requireFeature } from "@/lib/features-server";
import { getDict } from "@/lib/i18n/get-dictionary";
import { createClient } from "@/lib/supabase/server";
import { CustomersBoard } from "./customers-board";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "العملاء — غسيل ملابس",
};

export default async function CustomersPage() {
  const [session, dict] = await Promise.all([requireBranch(), getDict()]);
  await requireFeature(session.profile.organization_id, "customers", {
    role: session.profile.role,
    redirectTo: "/branch",
  });

  let customers: {
    id: string;
    branch_id: string;
    name: string;
    phone: string | null;
    customer_number: number;
    created_at: string;
    deleted_at: string | null;
  }[] = [];

  if (session.branch) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("customers")
      .select("id, branch_id, name, phone, customer_number, created_at, deleted_at")
      .eq("branch_id", session.branch.id)
      .order("created_at", { ascending: false });
    customers = data ?? [];
  }

  return (
    <CustomersBoard dict={dict} customers={customers} />
  );
}
