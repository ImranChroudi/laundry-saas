import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

import { BranchRowActions } from "./branch-row-actions";
import { BranchStatusBadge } from "./branch-status-badge";
import type { BranchDateFormatter } from "./use-branch-date-format";
import type { BranchRow, BranchRowHandlers } from "./types";

/** Desktop / tablet (≥ md) branch table. */
export function BranchesTable({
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
    <div className="hidden overflow-x-auto rounded-lg border md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{dict.branches.name}</TableHead>
            <TableHead>{dict.branches.email}</TableHead>
            <TableHead>{dict.branches.phone}</TableHead>
            <TableHead>{dict.branches.status}</TableHead>
            <TableHead className="text-end">{dict.branchDetail.cashBalance}</TableHead>
            <TableHead>{dict.branches.created}</TableHead>
            <TableHead>{dict.branches.lastLogin}</TableHead>
            <TableHead>{dict.branches.lastLogout}</TableHead>
            <TableHead className="text-end">
              {dict.branches.actions}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {branches.map((b) => (
            <TableRow
              key={b.id}
              className="cursor-pointer"
              onClick={() => handlers.onOpen(b)}
            >
              <TableCell className="font-medium">
                <span className="flex items-center gap-2">
                  {b.name}
                  {b.is_deleted ? (
                    <Badge variant="destructive">
                      {dict.branches.deleted}
                    </Badge>
                  ) : null}
                </span>
              </TableCell>
              <TableCell dir="ltr" className="text-start">
                {b.email}
              </TableCell>
              <TableCell dir="ltr" className="whitespace-nowrap text-start">
                {b.phone || dict.branches.dash}
              </TableCell>
              <TableCell>
                <BranchStatusBadge dict={dict} branch={b} />
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm">
                {fmtDate(b.created_at, b.timezone)}
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm">
                {fmtDate(b.last_login, b.timezone)}
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm">
                {fmtDate(b.last_logout, b.timezone)}
              </TableCell>
              <TableCell className="text-end font-mono tabular-nums">
                {b.cash_balance != null
                  ? formatMoney(dict, b.cash_balance)
                  : dict.branches.dash}
                <span className="text-muted-foreground text-xs ms-1">{dict.orders.currency}</span>
              </TableCell>
              <TableCell
                className="text-end"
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
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
