import Link from "next/link";
import { AlertTriangle, CreditCard } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { BillingEvaluation } from "@/lib/billing/state";
import type { Dict } from "@/lib/i18n/dictionaries";

/**
 * Non-blocking grace banner shown in the admin and branch layouts during the
 * 5 days after a due date (D7/D8). Access stays at full capability until the
 * grace deadline passes.
 */
export function BillingBanner({
  dict,
  evaluation,
  canPay = false,
}: {
  dict: Dict;
  evaluation: BillingEvaluation;
  canPay?: boolean;
}) {
  if (!evaluation.isGrace) return null;

  const days = evaluation.daysLeftInGrace ?? 0;

  return (
    <div
      role="alert"
      className="border-warning/40 bg-warning/12 text-warning-foreground border-b px-4 py-2.5"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div className="grid gap-0.5">
            <p className="text-sm font-semibold">{dict.billing.graceTitle}</p>
            <p className="text-xs leading-relaxed">
              {dict.billing.graceDescription
                .replace("{days}", String(days))
                .replace("{due}", formatDate(dict, evaluation.dueAt))}
            </p>
          </div>
        </div>
        {canPay ? (
          <Button asChild size="sm" variant="outline" className="shrink-0">
            <Link href="/admin/billing">
              <CreditCard className="size-4" />
              {dict.billing.payNow}
            </Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function formatDate(dict: Dict, iso: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(dict.branches.dateLocale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}
