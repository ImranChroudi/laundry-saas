"use client";

import { useMemo, useState, useTransition } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  createCustomerAction,
  softDeleteCustomerAction,
  updateCustomerAction,
} from "@/actions/customers";
import { Button } from "@/components/ui/button";
import { BranchPageHeader } from "@/components/branch/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatCustomerNumber } from "@/lib/format";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { cn } from "cn";
import type { Dict } from "@/lib/i18n/dictionaries";

const PAGE_SIZE = 12;

function replacePlaceholders(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (acc, [key, value]) => acc.replace(`{${key}}`, value),
    template
  );
}

const AVATAR_GRADIENTS = [
  "from-primary to-sky-500",
  "from-secondary to-blue-500",
  "from-emerald-500 to-teal-600",
  "from-amber-500 to-orange-600",
  "from-fuchsia-500 to-purple-600",
  "from-rose-500 to-pink-600",
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return (parts[0][0] ?? "") + (parts[1][0] ?? "");
}

export type CustomerRow = {
  id: string;
  branch_id: string;
  name: string;
  phone: string | null;
  customer_number: number;
  created_at: string;
  deleted_at: string | null;
};

export function CustomersBoard({
  dict,
  customers,
}: {
  dict: Dict;
  customers: CustomerRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [q, setQ] = useState<string>("");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [toDelete, setToDelete] = useState<CustomerRow | null>(null);

  // Hide soft-deleted rows.
  const rows = useMemo(
    () => customers.filter((c) => !c.deleted_at),
    [customers]
  );

  const visible = useMemo(() => {
    let out = rows;
    const needle = q.trim().toLowerCase();
    if (needle) {
      out = out.filter(
        (c) =>
          c.name.toLowerCase().includes(needle) ||
          (c.phone ?? "").toLowerCase().includes(needle)
      );
    }
    return out;
  }, [rows, q]);

  const hasCustomers = rows.length > 0;
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = visible.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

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
      <BranchPageHeader
        icon={Users}
        title={dict.customers.title}
        description={dict.customers.description}
        className="mb-6"
        actions={
          <Button
            size="lg"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus />
            {dict.customers.add}
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="text-muted-foreground absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={dict.customers.searchPlaceholder}
            className="bg-background h-10 ps-9 pe-4"
            aria-label={dict.customers.searchPlaceholder}
          />
        </div>
        <p className="text-muted-foreground text-sm">
          {dict.customers.countLabel.replace("{count}", String(visible.length))}
        </p>
      </div>

      {!hasCustomers ? (
        <Card>
          <EmptyState
            icon={Users}
            title={dict.customers.empty}
            description={dict.customers.emptyAction}
            action={
              <Button
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                <Plus />
                {dict.customers.add}
              </Button>
            }
          />
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={Search}
            title={dict.customers.noResults}
            className="py-10"
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pageRows.map((c, i) => (
              <Card
                key={c.id}
                size="sm"
                className="animate-fade-in-up hover:border-primary/25 transition-shadow hover:shadow-card-hover"
                style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br font-heading text-sm font-bold text-primary-foreground shadow-sm",
                        AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length]
                      )}
                    >
                      {initials(c.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                        {c.name}
                        <span
                          dir="ltr"
                          className="text-muted-foreground font-mono text-[11px] font-normal tabular-nums"
                        >
                          #{formatCustomerNumber(c.customer_number)}
                        </span>
                      </p>
                      {c.phone ? (
                        <p
                          dir="ltr"
                          className="text-muted-foreground mt-0.5 flex items-center gap-1 text-xs text-start"
                        >
                          <Phone className="size-3" />
                          {c.phone}
                        </p>
                      ) : (
                        <p className="text-muted-foreground mt-0.5 text-xs">—</p>
                      )}
                    </div>
                  </div>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={dict.customers.actions}
                      >
                        <span className="text-muted-foreground text-sm">•••</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuLabel>{c.name}</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => {
                          setEditing(c);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil />
                        {dict.customers.edit}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => setToDelete(c)}
                      >
                        <Trash2 />
                        {dict.customers.delete}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </Card>
            ))}
          </div>

          {pageCount > 1 ? (
            <div className="mt-5 flex items-center justify-between">
              <p className="text-muted-foreground text-sm">
                {replacePlaceholders(dict.customers.pageOf, {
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
                  aria-label={dict.customers.prev}
                >
                  <ChevronRight />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={safePage >= pageCount || pending}
                  onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                  aria-label={dict.customers.next}
                >
                  <ChevronLeft />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      {/* Add / edit */}
      <CustomerFormDialog
        dict={dict}
        customer={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={() => {
          setFormOpen(false);
          setEditing(null);
        }}
      />

      {/* Delete confirm */}
      <AlertDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {replacePlaceholders(dict.customers.deleteTitle, {
                name: toDelete?.name ?? "",
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dict.customers.deleteDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {dict.customers.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => {
                if (!toDelete) return;
                run(
                  () =>
                    softDeleteCustomerAction({ id: toDelete.id }).then((r) =>
                      "error" in r && !r.ok ? r : { ok: true }
                    ),
                  dict.customers.deletedSuccess
                );
                setToDelete(null);
              }}
            >
              {dict.customers.deleteConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function CustomerFormDialog({
  dict,
  customer,
  open,
  onOpenChange,
  onSaved,
}: {
  dict: Dict;
  customer: CustomerRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const editing = customer !== null;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onOpen(v: boolean) {
    onOpenChange(v);
    if (v) {
      setName(customer?.name ?? "");
      setPhone(customer?.phone ?? "");
    }
  }

  function submit() {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error(dict.customers.nameRequired);
      return;
    }
    startTransition(async () => {
      const payload = { name: trimmed, phone };
      const result = editing
        ? await updateCustomerAction({ ...payload, id: customer.id })
        : await createCustomerAction(payload);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.duplicate) {
        toast(
          dict.customers.duplicateByPhone.replace(
            "{number}",
            formatCustomerNumber(result.customer.customer_number)
          )
        );
      } else {
        toast.success(
          editing ? dict.customers.updatedSuccess : dict.customers.createdSuccess
        );
      }
      onSaved();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? dict.customers.edit : dict.customers.add}
          </DialogTitle>
          <DialogDescription>{dict.customers.description}</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          noValidate
          className="grid gap-4"
        >
          <label className="grid gap-2">
            <span className="text-sm font-medium">{dict.customers.nameLabel}</span>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={dict.customers.namePlaceholder}
              autoComplete="off"
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-medium">{dict.customers.phoneLabel}</span>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              dir="ltr"
              placeholder={dict.customers.phonePlaceholder}
              autoComplete="off"
            />
          </label>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              {dict.customers.cancel}
            </Button>
            <Button type="submit" disabled={pending}>
              {dict.customers.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}