import { Clock } from "lucide-react";
import Link from "next/link";

import { requireBranch } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";

export const dynamic = "force-dynamic";

export default async function ComingSoonPage() {
  await requireBranch();
  const dict = await getDict();

  return (
    <div className="grid min-h-[60vh] place-items-center">
      <div className="grid max-w-sm gap-3 rounded-2xl border bg-card/60 p-10 text-center">
        <Clock className="text-muted-foreground mx-auto size-8" />
        <p className="text-muted-foreground text-sm">{dict.branchHome.comingSoon}</p>
        <div>
          <Link href="/branch" className="text-sm underline">
            {dict.common.back}
          </Link>
        </div>
      </div>
    </div>
  );
}