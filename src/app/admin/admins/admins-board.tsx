"use client";

import { useMemo, useState, useTransition } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Mail,
  Pencil,
  Phone,
  Plus,
  Power,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  deleteAdminAction,
  restoreAdminAction,
  setAdminActiveAction,
} from "@/actions/admins-management";
import type { AdminRow } from "@/actions/admins-management";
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
import type { Dict } from "@/lib/i18n/dictionaries";
import { ROLE } from "@/lib/auth/roles";

import { AdminFormDialog } from "./admin-form-dialog";
import type { BranchOption } from "./admin-form-dialog";

const PAGE_SIZE = 8;

function replacePlaceholders(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (acc, [key, value]) => acc.replace(`{${key}}`, value),
    template
  );
}

export function AdminsBoard({
  dict,
  admins,
  branches,
  currentProfileId,
  initialError,
}: {
  dict: Dict;
  admins: AdminRow[];
  branches: BranchOption[];
  currentProfileId: string;
  initialError: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "super_admin" | "admin">("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive" | "deleted"
  >("all");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdminRow | null>(null);
  const [toDelete, setToDelete] = useState<AdminRow | null>(null);
  const [toToggle, setToToggle] = useState<AdminRow | null>(null);
  const toggleTarget = !toToggle?.is_active;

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
    return iso ? dateFmt.format(new Date(iso)) : dict.branches.dash;
  }

  function branchName(branchId: string): string {
    return branches.find((b) => b.id === branchId)?.name ?? branchId;
  }

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return admins.filter((admin) => {
      if (admin.role !== ROLE.ADMIN && admin.role !== ROLE.SUPER_ADMIN) return false;
      if (roleFilter !== "all" && admin.role !== roleFilter) return false;
      const deleted = admin.deleted_at !== null;
      if (statusFilter === "active" && (!admin.is_active || deleted)) return false;
      if (statusFilter === "inactive" && (admin.is_active || deleted)) return false;
      if (statusFilter === "deleted" && !deleted) return false;
      if (!needle) return true;
      return `${admin.full_name} ${admin.phone ?? ""} ${admin.email}`
        .toLowerCase()
        .includes(needle);
    });
  }, [admins, q, roleFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasAdmins = admins.length > 0;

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
            {dict.adminManagement.title}
          </h1>
          <p className="text-muted-foreground text-sm">
            {dict.adminManagement.description}
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus />
          {dict.adminManagement.addAdmin}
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
                placeholder={dict.adminManagement.searchPlaceholder}
                className="pe-4 ps-9"
                aria-label={dict.adminManagement.searchPlaceholder}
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
                <SelectTrigger
                  className="w-full sm:w-44"
                  aria-label={dict.adminManagement.role}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{dict.adminManagement.filterAll}</SelectItem>
                  <SelectItem value="super_admin">
                    {dict.adminManagement.superAdminLabel}
                  </SelectItem>
                  <SelectItem value="admin">
                    {dict.adminManagement.adminLabel}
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
                <SelectTrigger
                  className="w-full sm:w-44"
                  aria-label={dict.adminManagement.status}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{dict.adminManagement.filterAll}</SelectItem>
                  <SelectItem value="active">
                    {dict.adminManagement.filterActive}
                  </SelectItem>
                  <SelectItem value="inactive">
                    {dict.adminManagement.filterInactive}
                  </SelectItem>
                  <SelectItem value="deleted">
                    {dict.adminManagement.filterDeleted}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {initialError ? (
            <p role="alert" className="text-destructive py-8 text-center text-sm">
              {initialError}
            </p>
          ) : !hasAdmins ? (
            <div className="grid place-items-center gap-3 py-12 text-center">
              <CheckCircle2 className="text-muted-foreground size-8" />
              <p className="text-muted-foreground text-sm">
                {dict.adminManagement.empty}
              </p>
              <p className="text-muted-foreground text-xs">
                {dict.adminManagement.emptyAction}
              </p>
            </div>
          ) : visible.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              {dict.adminManagement.noResults}
            </p>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-lg border md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{dict.adminManagement.name}</TableHead>
                      <TableHead>{dict.adminManagement.role}</TableHead>
                      <TableHead>{dict.adminManagement.status}</TableHead>
                      <TableHead>{dict.adminManagement.permissions}</TableHead>
                      <TableHead>{dict.adminManagement.branches}</TableHead>
                      <TableHead>{dict.adminManagement.lastLoginAt}</TableHead>
                      <TableHead>{dict.adminManagement.registeredAt}</TableHead>
                      <TableHead className="text-end">
                        {dict.adminManagement.actions}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((admin) => (
                      <TableRow key={admin.id}>
                        <TableCell>
                          <div className="font-medium">{admin.full_name}</div>
                          {admin.email ? (
                            <div className="text-muted-foreground text-xs" dir="ltr">
                              {admin.email}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <RoleBadge dict={dict} admin={admin} />
                        </TableCell>
                        <TableCell>
                          <StatusBadge dict={dict} admin={admin} />
                        </TableCell>
                        <TableCell className="max-w-56">
                          <PermissionPreview dict={dict} admin={admin} />
                        </TableCell>
                        <TableCell className="max-w-56">
                          <span className="text-sm">
                            {admin.role === ROLE.SUPER_ADMIN
                              ? dict.adminManagement.globalScope
                              : admin.branch_ids.length === 0
                                ? dict.adminManagement.noScope
                                : admin.branch_ids
                                    .map(branchName)
                                    .join(", ")}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">
                          {fmtDate(admin.last_login_at)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">
                          {fmtDate(admin.created_at)}
                        </TableCell>
                        <TableCell className="text-end">
                          <AdminRowActions
                            dict={dict}
                            admin={admin}
                            isSelf={admin.id === currentProfileId}
                            onEdit={() => {
                              setEditing(admin);
                              setFormOpen(true);
                            }}
                            onToggle={() => setToToggle(admin)}
                            onDelete={() => setToDelete(admin)}
                            onRestore={() =>
                              run(
                                () => restoreAdminAction({ id: admin.id }),
                                dict.adminManagement.restoreSuccess
                              )
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="grid gap-3 md:hidden">
                {visible.map((admin) => (
                  <div key={admin.id} className="rounded-lg border p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{admin.full_name}</span>
                        <RoleBadge dict={dict} admin={admin} />
                        {admin.deleted_at ? (
                          <Badge variant="destructive">
                            {dict.adminManagement.deleted}
                          </Badge>
                        ) : null}
                      </div>
                      <StatusBadge dict={dict} admin={admin} />
                    </div>

                    <dl className="text-muted-foreground mt-3 grid gap-1.5 text-sm">
                      <div className="flex items-center gap-2" dir="ltr">
                        <Mail className="h-3.5 w-3.5 shrink-0" />
                        <dd className="ms-0">{admin.email || dict.branches.dash}</dd>
                      </div>
                      <div className="flex items-center gap-2" dir="ltr">
                        <Phone className="h-3.5 w-3.5 shrink-0" />
                        <dd className="ms-0">
                          {admin.phone || dict.branches.dash}
                        </dd>
                      </div>
                      <div className="text-muted-foreground mt-2 space-y-0.5 text-xs">
                        <p>
                          {dict.adminManagement.registeredAt}: {fmtDate(admin.created_at)}
                        </p>
                        <p>
                          {dict.adminManagement.lastLoginAt}: {fmtDate(admin.last_login_at)}
                        </p>
                        <p>
                          {dict.adminManagement.branches}:{" "}
                          {admin.role === ROLE.SUPER_ADMIN
                            ? dict.adminManagement.globalScope
                            : admin.branch_ids.length === 0
                              ? dict.adminManagement.noScope
                              : admin.branch_ids.map(branchName).join(", ")}
                        </p>
                        <p>
                          {dict.adminManagement.permissions}:{" "}
                          <PermissionPreview dict={dict} admin={admin} />
                        </p>
                      </div>
                    </dl>

                    <div className="mt-3 flex justify-end">
                      <AdminRowActions
                        dict={dict}
                        admin={admin}
                        isSelf={admin.id === currentProfileId}
                        onEdit={() => {
                          setEditing(admin);
                          setFormOpen(true);
                        }}
                        onToggle={() => setToToggle(admin)}
                        onDelete={() => setToDelete(admin)}
                        onRestore={() =>
                          run(
                            () => restoreAdminAction({ id: admin.id }),
                            dict.adminManagement.restoreSuccess
                          )
                        }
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

      <AdminFormDialog
        dict={dict}
        admin={editing}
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
            <AlertDialogTitle>{dict.branches.toggleTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {toggleTarget ? dict.branches.activate : dict.branches.deactivate}{" "}
              “{toToggle?.full_name ?? ""}”؟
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
                    setAdminActiveAction({
                      id: toToggle.id,
                      is_active: toggleTarget,
                    }),
                  dict.adminManagement.activeChanged
                );
                setToToggle(null);
              }}
            >
              {dict.branches.confirm}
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
              {dict.adminManagement.delete} “{toDelete?.full_name ?? ""}”؟
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dict.branches.deleteHint}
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
                  () => deleteAdminAction({ id: toDelete.id }),
                  dict.adminManagement.deletedSuccess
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

function RoleBadge({ dict, admin }: { dict: Dict; admin: AdminRow }) {
  return admin.role === ROLE.SUPER_ADMIN ? (
    <Badge>{dict.adminManagement.superAdminLabel}</Badge>
  ) : (
    <Badge variant="secondary">{dict.adminManagement.adminLabel}</Badge>
  );
}

function StatusBadge({ dict, admin }: { dict: Dict; admin: AdminRow }) {
  if (admin.deleted_at) {
    return <Badge variant="destructive">{dict.adminManagement.deleted}</Badge>;
  }
  return admin.is_active ? (
    <Badge variant="default">{dict.adminManagement.active}</Badge>
  ) : (
    <Badge variant="secondary">{dict.adminManagement.inactive}</Badge>
  );
}

function PermissionPreview({ dict, admin }: { dict: Dict; admin: AdminRow }) {
  if (admin.role === ROLE.SUPER_ADMIN) {
    return <span className="text-sm">{dict.branches.dash}</span>;
  }
  if (admin.permissions.length === 0) {
    return <span className="text-sm">{dict.branches.dash}</span>;
  }
  const labels = admin.permissions.map(
    (key) =>
      dict.adminManagement.permissionStrings[
        key as keyof typeof dict.adminManagement.permissionStrings
      ] ?? key
  );
  const first = labels.slice(0, 2);
  return (
    <span className="block text-sm">
      {first.join(", ")}
      {labels.length > 2 ? ` +${labels.length - 2}` : ""}
    </span>
  );
}

function AdminRowActions({
  dict,
  admin,
  isSelf,
  onEdit,
  onToggle,
  onDelete,
  onRestore,
}: {
  dict: Dict;
  admin: AdminRow;
  isSelf: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  onRestore: () => void;
}) {
  if (isSelf) {
    return (
      <span className="text-muted-foreground text-xs">
        {dict.adminManagement.editSelf}
      </span>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={dict.adminManagement.actions}
        >
          {admin.deleted_at ? (
            <RotateCcw />
          ) : (
            <span className="text-muted-foreground text-sm">•••</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{admin.full_name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {admin.deleted_at ? (
          <DropdownMenuItem onClick={onRestore}>
            <RotateCcw />
            {dict.adminManagement.restore}
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem onClick={onEdit}>
              <Pencil />
              {dict.adminManagement.editAdmin}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onToggle}>
              <Power />
              {admin.is_active
                ? dict.branches.deactivate
                : dict.branches.activate}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash2 />
              {dict.adminManagement.delete}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}