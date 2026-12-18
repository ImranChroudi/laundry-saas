import { Mail, Phone } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

import { BranchRowActions } from "./branch-row-actions";
import { BranchStatusBadge } from "./branch-status-badge";
import type { BranchDateFormatter } from "./use-branch-date-format";
import type { BranchRow, BranchRowHandlers } from "./types";

/** Mobile / tablet (< md) branch cards. */
export function BranchesCards({
  dict,
  branches,
  fmtDate,
  handlers,
}: {
  dict: Dict;
  branches: BranchRow[];
  fmtDate: BranchDateFormatter;
  handlers: BranchRowHandlers;
}) {
  return (
    <div className="grid gap-3 md:hidden">
      {branches.map((b) => (
        <div
          key={b.id}
          onClick={() => handlers.onOpen(b)}
          className="cursor-pointer rounded-lg border p-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-medium">{b.name}</span>
              {b.is_deleted ? (
                <Badge variant="destructive">
                  {dict.branches.deleted}
                </Badge>
              ) : null}
            </div>
            <BranchStatusBadge dict={dict} branch={b} />
          </div>

          <dl className="text-muted-foreground mt-3 grid gap-1.5 text-sm">
            <div className="flex items-center gap-2" dir="ltr">
              <Mail className="h-3.5 w-3.5 shrink-0" />
              <dd className="ms-0">{b.email}</dd>
            </div>
            <div className="flex items-center gap-2" dir="ltr">
              <Phone className="h-3.5 w-3.5 shrink-0" />
              <dd className="ms-0">{b.phone || dict.branches.dash}</dd>
            </div>
            <div className="flex items-center gap-2" dir="ltr">
              <span className="text-muted-foreground">{dict.branchDetail.cashBalance}</span>
              <dd className="ms-0 font-mono tabular-nums">
                {b.cash_balance != null
                  ? formatMoney(dict, b.cash_balance)
                  : dict.branches.dash}
                <span className="text-muted-foreground text-xs ms-1">{dict.orders.currency}</span>
              </dd>
            </div>
            <div className="text-muted-foreground mt-2 space-y-0.5 text-xs">
              <p>
                {dict.branches.created}: {fmtDate(b.created_at, b.timezone)}
              </p>
              <p>
                {dict.branches.lastLogin}: {fmtDate(b.last_login, b.timezone)}
              </p>
              <p>
                {dict.branches.lastLogout}: {fmtDate(b.last_logout, b.timezone)}
              </p>
            </div>
          </dl>

          <div
            className="mt-3 flex justify-end"
            onClick={(e) => e.stopPropagation()}
          >
            <BranchRowActions
              dict={dict}
              branch={b}
              onEdit={() => handlers.onEdit(b)}
              onToggle={() => handlers.onToggle(b)}
              onDelete={() => handlers.onDelete(b)}
              onRestore={() => handlers.onRestore(b)}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
