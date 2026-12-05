"use client";

import { useMemo, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, Power, Search, Trash2, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  deleteUserAction,
  setUserActiveAction,
  type UserRow,
} from "@/super-admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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
import type { Dict } from "@/lib/i18n/dictionaries";

import { UserFormDialog, type BranchOption } from "./user-form-dialog";

const PAGE_SIZE = 8;

function replacePlaceholders(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (acc, [key, value]) => acc.replace(`{${key}}`, value),
    template
  );
}

export function UsersBoard({
  dict,
  users,
  branches,
  initialError,
}: {
  dict: Dict;
  users: UserRow[];
  branches: BranchOption[];
  initialError: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "admin" | "accountant">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [toDelete, setToDelete] = useState<UserRow | null>(null);
  const [toToggle, setToToggle] = useState<UserRow | null>(null);
  const toToggleActive = !!toToggle?.is_active;

  const branchName = useMemo(() => {
    const map = new Map(branches.map((b) => [b.id, b.name]));
    return (id: string) => map.get(id) ?? id.slice(0, 8);
  }, [branches]);

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(dict.branches.dateLocale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    [dict.branches.dateLocale]
  );

  function fmtDate(iso: string | null): string {
    return iso ? dateFmt.format(new Date(iso)) : "—";
  }

  const rows = useMemo(() => {
    let out = users;
    if (roleFilter !== "all") out = out.filter((u) => u.role === roleFilter);
    if (statusFilter === "active") out = out.filter((u) => u.is_active);
    else if (statusFilter === "inactive") out = out.filter((u) => !u.is_active);
    const needle = q.trim().toLowerCase();
    if (needle) {
      out = out.filter((u) =>
        `${u.full_name} ${u.email}`.toLowerCase().includes(needle)
      );
    }
    return out;
  }, [users, q, roleFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasUsers = users.length > 0;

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
            {dict.userManagement.title}
          </h1>
          <p className="text-muted-foreground text-sm">
            {dict.userManagement.description}
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus />
          {dict.userManagement.addUser}
        </Button>
      </div>

      <Card>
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
                placeholder={dict.userManagement.searchPlaceholder}
                className="pe-4 ps-9"
                aria-label={dict.userManagement.searchPlaceholder}
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Select
                value={roleFilter}
                onValueChange={(v) => {
                  setRoleFilter(v as typeof roleFilter);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-40" aria-label={dict.userManagement.role}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{dict.userManagement.filterAll}</SelectItem>
                  <SelectItem value="admin">{dict.userManagement.adminLabel}</SelectItem>
                  <SelectItem value="accountant">
                    {dict.userManagement.accountantLabel}
                  </SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v as typeof statusFilter);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-40" aria-label={dict.userManagement.status}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{dict.userManagement.filterAll}</SelectItem>
                  <SelectItem value="active">{dict.userManagement.filterActive}</SelectItem>
                  <SelectItem value="inactive">{dict.userManagement.filterInactive}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {initialError ? (
            <p role="alert" className="text-destructive py-8 text-center text-sm">
              {dict.userManagement.genericError}
            </p>
          ) : !hasUsers ? (
            <div className="grid place-items-center gap-3 py-12 text-center">
              <Users className="text-muted-foreground size-8" />
              <p className="text-muted-foreground text-sm">
                {dict.userManagement.empty}
              </p>
              <p className="text-muted-foreground text-xs">
                {dict.userManagement.emptyAction}
              </p>
            </div>
          ) : visible.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              {dict.userManagement.noResults}
            </p>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-lg border md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{dict.userManagement.name}</TableHead>
                      <TableHead>{dict.userManagement.email}</TableHead>
                      <TableHead>{dict.userManagement.role}</TableHead>
                      <TableHead>{dict.userManagement.assignedBranches}</TableHead>
                      <TableHead>{dict.userManagement.status}</TableHead>
                      <TableHead>{dict.userManagement.lastLoginAt}</TableHead>
                      <TableHead className="text-end">
                        {dict.userManagement.actions}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="font-medium">{u.full_name}</TableCell>
                        <TableCell dir="ltr" className="text-start text-sm">
                          {u.email}
                        </TableCell>
                        <TableCell>
                          <RoleBadge dict={dict} role={u.role} />
                        </TableCell>
                        <TableCell>
                          <span className="text-muted-foreground line-clamp-1 max-w-44 text-sm">
                            {u.branch_ids.length ? (
                              u.branch_ids.map(branchName).join("، ")
                            ) : (
                              <span className="italic">—</span>
                            )}
                          </span>
                        </TableCell>
                        <TableCell>
                          <StatusBadge dict={dict} active={u.is_active} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">
                          {fmtDate(u.last_login_at)}
                        </TableCell>
                        <TableCell className="text-end">
                          <UserRowActions
                            dict={dict}
                            onEdit={() => {
                              setEditing(u);
                              setFormOpen(true);
                            }}
                            onToggle={() => setToToggle(u)}
                            onDelete={() => setToDelete(u)}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="grid gap-3 md:hidden">
                {visible.map((u) => (
                  <div key={u.id} className="rounded-lg border p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{u.full_name}</p>
                        <p dir="ltr" className="text-muted-foreground truncate text-sm">
                          {u.email}
                        </p>
                      </div>
                      <StatusBadge dict={dict} active={u.is_active} />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <RoleBadge dict={dict} role={u.role} />
                    </div>
                    <p className="text-muted-foreground mt-2 text-xs">
                      {dict.userManagement.assignedBranches}:{" "}
                      {u.branch_ids.length
                        ? u.branch_ids.map(branchName).join("، ")
                        : "—"}
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {dict.userManagement.lastLoginAt}: {fmtDate(u.last_login_at)}
                    </p>
                    <div className="mt-3 flex justify-end">
                      <UserRowActions
                        dict={dict}
                        onEdit={() => {
                          setEditing(u);
                          setFormOpen(true);
                        }}
                        onToggle={() => setToToggle(u)}
                        onDelete={() => setToDelete(u)}
                      />
                    </div>
                  </div>
                ))}
              </div>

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
                      onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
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

      <UserFormDialog
        dict={dict}
        user={editing}
        branches={branches}
        open={formOpen}
        onOpenChange={setFormOpen}
      />

      <AlertDialog
        open={toToggle !== null}
        onOpenChange={(open) => !open && setToToggle(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dict.userManagement.toggleTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {replacePlaceholders(dict.userManagement.toggleDescription, {
                name: toToggle?.full_name ?? "",
                action: toToggleActive
                  ? dict.userManagement.deactivate
                  : dict.userManagement.activate,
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
                  () =>
                    setUserActiveAction({
                      id: toToggle.id,
                      active: !toToggleActive,
                    }),
                  dict.userManagement.activeChanged
                );
                setToToggle(null);
              }}
            >
              {dict.userManagement.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {replacePlaceholders(dict.userManagement.deleteTitle, {
                name: toDelete?.full_name ?? "",
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dict.userManagement.deleteDescription}
              <br />
              <span className="text-muted-foreground text-xs">
                {dict.userManagement.deleteHint}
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
                  () => deleteUserAction({ id: toDelete.id }),
                  dict.userManagement.deletedSuccess
                );
                setToDelete(null);
              }}
            >
              {dict.userManagement.deleteConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function RoleBadge({ dict, role }: { dict: Dict; role: UserRow["role"] }) {
  if (role === "accountant") {
    return <Badge variant="secondary">{dict.userManagement.accountantLabel}</Badge>;
  }
  return <Badge variant="default">{dict.userManagement.adminLabel}</Badge>;
}

function StatusBadge({ dict, active }: { dict: Dict; active: boolean }) {
  return active ? (
    <Badge variant="default">{dict.userManagement.active}</Badge>
  ) : (
    <Badge variant="secondary">{dict.userManagement.inactive}</Badge>
  );
}

function UserRowActions({
  dict,
  onEdit,
  onToggle,
  onDelete,
}: {
  dict: Dict;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={dict.userManagement.actions}>
          <span className="text-muted-foreground text-sm">•••</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}>
          <Pencil />
          {dict.userManagement.editUser}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onToggle}>
          <Power />
          {dict.userManagement.deactivate}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2 />
          {dict.userManagement.delete}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}