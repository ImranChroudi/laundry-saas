"use client";

import { useMemo, useState, useTransition } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Mail,
  Pencil,
  Phone,
  Plus,
  Power,
  RotateCcw,
  Search,
  Trash2,
  Banknote,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  restoreBranchAction,
  setBranchActiveAction,
  softDeleteBranchAction,
} from "@/actions/branches";
import { adjustCashAction } from "@/actions/branch-operations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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

import { BranchFormDialog, type BranchRow } from "./branch-form-dialog";

const PAGE_SIZE = 8;

function replacePlaceholders(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (acc, [key, value]) => acc.replace(`{${key}}`, value),
    template
  );
}

import { canOperate, type Role } from "@/lib/auth/roles";

export function BranchesBoard({
  dict,
  branches,
  initialError,
  userRole,
}: {
  dict: Dict;
  branches: BranchRow[];
  initialError: string | null;
  userRole: Role;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "inactive">("all");
  const [showDeleted, setShowDeleted] = useState(false);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BranchRow | null>(null);
  const [toDelete, setToDelete] = useState<BranchRow | null>(null);
  const [toToggle, setToToggle] = useState<BranchRow | null>(null);
  const toToggleTarget = !toToggle?.is_active;

  // Format in each branch's own timezone. Without an explicit `timeZone`, the
  // server (UTC) and the browser (local) render different strings, which makes
  // React throw a hydration mismatch.
  const dateFmts = useMemo(() => {
    const make = (timeZone: string) =>
      new Intl.DateTimeFormat(dict.branches.dateLocale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone,
      });
    const map = new Map<string, Intl.DateTimeFormat>();
    map.set("UTC", make("UTC"));
    for (const branch of branches) {
      const timeZone = branch.timezone || "UTC";
      if (!map.has(timeZone)) map.set(timeZone, make(timeZone));
    }
    return map;
  }, [branches, dict.branches.dateLocale]);

  function fmtDate(iso: string | null, timeZone?: string | null): string {
    if (!iso) return dict.branches.dash;
    const fmt = dateFmts.get(timeZone || "UTC") ?? dateFmts.get("UTC")!;
    return fmt.format(new Date(iso));
  }

  const rows = useMemo(() => {
    let out = branches;
    if (!showDeleted) out = out.filter((b) => !b.is_deleted);
    if (filter === "active") out = out.filter((b) => b.is_active);
    else if (filter === "inactive") out = out.filter((b) => !b.is_active);
    const needle = q.trim().toLowerCase();
    if (needle) out = out.filter((b) => b.name.toLowerCase().includes(needle));
    return out;
  }, [branches, q, filter, showDeleted]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasBranches = branches.length > 0;

  function run(
    op: () => Promise<{ ok: true } | { ok: false; error: string }>,
    success: string
  ) {
    startTransition(async () => {
      const result = await op();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      router.refresh();
    });
  }

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-semibold">
            {dict.branches.title}
          </h1>
          <p className="text-muted-foreground text-sm">
            {dict.branches.description}
          </p>
        </div>
        {canOperate(userRole) && (
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus />
          {dict.branches.add}
        </Button>
      )}
      </div>

      <Card>
        {/* Toolbar */}
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:w-72">
              <Search className="text-muted-foreground absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2" />
              <Input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder={dict.branches.searchPlaceholder}
                className="pe-4 ps-9"
                aria-label={dict.branches.searchPlaceholder}
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Select
                value={filter}
                onValueChange={(v) => {
                  setFilter(v as typeof filter);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-44" aria-label={dict.branches.status}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{dict.branches.filterAll}</SelectItem>
                  <SelectItem value="active">
                    {dict.branches.filterActive}
                  </SelectItem>
                  <SelectItem value="inactive">
                    {dict.branches.filterInactive}
                  </SelectItem>
                </SelectContent>
              </Select>

              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={showDeleted}
                  onCheckedChange={(v) => {
                    setShowDeleted(v === true);
                    setPage(1);
                  }}
                />
                {dict.branches.showDeleted}
              </label>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {initialError ? (
            <p role="alert" className="text-destructive py-8 text-center text-sm">
              {dict.branches.genericError}
            </p>
          ) : !hasBranches ? (
            <div className="grid place-items-center gap-3 py-12 text-center">
              <CheckCircle2 className="text-muted-foreground size-8" />
              <p className="text-muted-foreground text-sm">
                {dict.branches.noBranches}
              </p>
              <p className="text-muted-foreground text-xs">
                {dict.branches.emptyAdd}
              </p>
            </div>
          ) : visible.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              {dict.branches.noResults}
            </p>
          ) : (
            <>
              {/* Desktop / tablet ≥ md: table */}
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
                    {visible.map((b) => (
                      <TableRow
                        key={b.id}
                        className="cursor-pointer"
                        onClick={() => router.push(`/admin/branches/${b.id}`)}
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
                          <StatusBadge dict={dict} branch={b} />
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
                          <span className="text-muted-foreground text-xs ml-1">{dict.orders.currency}</span>
                        </TableCell>
                        <TableCell
                          className="text-end"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <BranchRowActions
                            dict={dict}
                            branch={b}
                            onEdit={() => {
                              setEditing(b);
                              setFormOpen(true);
                            }}
                            onToggle={() => setToToggle(b)}
                            onDelete={() => setToDelete(b)}
                            onRestore={() =>
                              run(
                                () => restoreBranchAction({ id: b.id }),
                                dict.branches.restoreSuccess
                              )
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile / tablet < md: card list */}
              <div className="grid gap-3 md:hidden">
                {visible.map((b) => (
                  <div
                    key={b.id}
                    onClick={() => router.push(`/admin/branches/${b.id}`)}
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
                      <StatusBadge dict={dict} branch={b} />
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
                          <span className="text-muted-foreground text-xs ml-1">{dict.orders.currency}</span>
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
                        onEdit={() => {
                          setEditing(b);
                          setFormOpen(true);
                        }}
                        onToggle={() => setToToggle(b)}
                        onDelete={() => setToDelete(b)}
                        onRestore={() =>
                          run(
                            () => restoreBranchAction({ id: b.id }),
                            dict.branches.restoreSuccess
                          )
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              {pageCount > 1 ? (
                <div className="flex items-center justify-between pt-4">
                  <p className="text-muted-foreground text-sm">
                    {replacePlaceholders(dict.branches.pageOf, {
                      current: String(safePage),
                      total: String(pageCount),
                    })}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={safePage <= 1 || pending}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      aria-label={dict.branches.prev}
                    >
                      <ChevronRight />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={safePage >= pageCount || pending}
                      onClick={() =>
                        setPage((p) => Math.min(pageCount, p + 1))
                      }
                      aria-label={dict.branches.next}
                    >
                      <ChevronLeft />
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <BranchFormDialog
        dict={dict}
        branch={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
      />

      {/* Toggle confirmation */}
      <AlertDialog
        open={toToggle !== null}
        onOpenChange={(open) => !open && setToToggle(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dict.branches.toggleTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {replacePlaceholders(dict.branches.toggleDescription, {
                name: toToggle?.name ?? "",
                action: toToggleTarget ? dict.branches.activate : dict.branches.deactivate,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {dict.branches.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => {
                if (!toToggle) return;
                run(
                  () => setBranchActiveAction({ id: toToggle.id, active: toToggleTarget }),
                  dict.branches.activeChanged
                );
                setToToggle(null);
              }}
            >
              {dict.branches.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Soft-delete confirmation */}
      <AlertDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {replacePlaceholders(dict.branches.deleteTitle, {
                name: toDelete?.name ?? "",
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dict.branches.deleteDescription}
              <br />
              <span className="text-muted-foreground text-xs">
                {dict.branches.deleteHint}
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {dict.branches.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={() => {
                if (!toDelete) return;
                run(
                  () => softDeleteBranchAction({ id: toDelete.id }),
                  dict.branches.deletedSuccess
                );
                setToDelete(null);
              }}
            >
              {dict.branches.deleteConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function StatusBadge({
  dict,
  branch,
}: {
  dict: Dict;
  branch: BranchRow;
}) {
  if (branch.is_deleted) {
    return <Badge variant="destructive">{dict.branches.deleted}</Badge>;
  }
  return branch.is_active ? (
    <Badge variant="default">{dict.branches.active}</Badge>
  ) : (
    <Badge variant="secondary">{dict.branches.inactive}</Badge>
  );
}

function BranchRowActions({
  dict,
  branch,
  onEdit,
  onToggle,
  onDelete,
  onRestore,
}: {
  dict: Dict;
  branch: BranchRow;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  onRestore: () => void;
}) {
  const [cashOpen, setCashOpen] = useState(false);
  const [cashAmount, setCashAmount] = useState("");
  const [cashNote, setCashNote] = useState("");
  const [cashSubtract, setCashSubtract] = useState(false);
  const [cashPending, setCashPending] = useState(false);
  const router = useRouter();

  const handleAdjustCash = async () => {
    const amount = Number(cashAmount);
    if (!amount || amount <= 0) {
      toast.error("Invalid amount");
      return;
    }
    setCashPending(true);
    const result = await adjustCashAction({
      branch_id: branch.id,
      amount,
      subtract: cashSubtract,
      note: cashNote || undefined,
    });
    setCashPending(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Cash adjusted successfully");
    setCashOpen(false);
    setCashAmount("");
    setCashNote("");
    setCashSubtract(false);
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={dict.branches.actions}>
          {branch.is_deleted ? (
            <RotateCcw />
          ) : (
            <span className="text-muted-foreground text-sm">•••</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{branch.name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/admin/branches/${branch.id}`}>
            <Eye />
            {dict.common.details}
          </Link>
        </DropdownMenuItem>
        {branch.is_deleted ? (
          <DropdownMenuItem onClick={onRestore}>
            <RotateCcw />
            {dict.branches.restore}
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem onClick={onEdit}>
              <Pencil />
              {dict.branches.edit}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onToggle}>
              <Power />
              {branch.is_active
                ? dict.branches.deactivate
                : dict.branches.activate}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setCashOpen(true)}>
              <Banknote />
              {dict.branchDetail.adjustCash}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash2 />
              {dict.branches.delete}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}