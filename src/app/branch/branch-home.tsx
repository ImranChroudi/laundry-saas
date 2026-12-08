"use client";

import {
  ArrowUpRight,
  CheckCircle2,
  Mail,
  Package,
  PlusCircle,
  ShoppingBag,
  Store,
  UserCheck,
  UserRoundPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { checkInAction, checkOutAction } from "@/actions/attendance";
import { createProductSaleAction } from "@/actions/orders";
import { useSignOut } from "@/components/auth/use-sign-out";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "cn";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { parseMatricule } from "@/lib/validators/branch-account";

type BranchHomeEmployee = {
  id: string;
  matricule: string;
  name: string;
  is_active: boolean;
};

type BranchHomeBranch = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  cash_balance?: number;
  is_active: boolean;
} | null;

type BranchHomeAttendance = {
  id: string;
  employee_id: string;
  first_login: string;
  last_logout: string | null;
};

type BranchHomeProduct = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  photo_url: string | null;
};

function storageKey(branchId: string | null) {
  return branchId ? `bl_checkin_${branchId}` : null;
}

function QuickAction({
  href,
  icon: Icon,
  title,
  hint,
  primary = false,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  hint: string;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group shadow-card hover:shadow-card-hover flex items-start gap-3 rounded-2xl border p-4 transition-all hover:-translate-y-0.5",
        primary
          ? "border-primary/30 bg-primary/5 hover:border-primary/50"
          : "bg-card hover:border-primary/30"
      )}
    >
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl",
          primary
            ? "bg-primary text-primary-foreground shadow-primary/20 shadow-sm"
            : "bg-muted text-primary"
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="text-muted-foreground mt-0.5 block text-xs leading-snug">
          {hint}
        </span>
      </span>
      <ArrowUpRight className="text-muted-foreground group-hover:text-primary mt-0.5 size-4 shrink-0 transition-colors" />
    </Link>
  );
}

export function BranchHome({
  dict,
  userName,
  userEmail,
  branch,
  employees,
  todayAttendance,
  products,
  features = [],
}: {
  dict: Dict;
  userName: string;
  userEmail: string;
  branch: BranchHomeBranch;
  employees: BranchHomeEmployee[];
  todayAttendance: BranchHomeAttendance[];
  products: BranchHomeProduct[];
  features?: string[];
}) {
  const productsEnabled = features.includes("products");
  const customersEnabled = features.includes("customers");
  const router = useRouter();
  const signOut = useSignOut(dict.common.signOutError);
  const [matricule, setMatricule] = useState("");
  const [active, setActive] = useState<{
    matricule: string;
    name: string;
  } | null>(() => {
    if (typeof window === "undefined") return null;
    const key = storageKey(branch?.id ?? null);
    if (!key) return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      localStorage.removeItem(key);
      return null;
    }
  });
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const d = dict.branchHome;

  const key = storageKey(branch?.id ?? null);

  function setAndStore(next: { matricule: string; name: string } | null) {
    setActive(next);
    if (key) {
      if (next) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
    }
  }

  // The DB is the source of truth: this device's remembered employee counts
  // as active only while their attendance row still has no logout.
  const activeEmployee = active
    ? employees.find((e) => e.matricule === active.matricule)
    : undefined;
  const activeStillPresent =
    !!active &&
    !!activeEmployee &&
    todayAttendance.some(
      (row) => row.employee_id === activeEmployee.id && !row.last_logout,
    );
  const currentlyActive = active && activeStillPresent ? active : null;

  function submitCheckin(e: React.FormEvent) {
    e.preventDefault();
    if (!branch) return;

    const parsed = parseMatricule(dict, matricule);
    if (!parsed) {
      toast.error(d.matriculeInvalid);
      return;
    }

    if (currentlyActive) {
      if (parsed !== currentlyActive.matricule) {
        toast.error(d.matriculeMismatch);
        return;
      }
      const emp = employees.find((e) => e.matricule === parsed && e.is_active);
      if (!emp) {
        toast.error(d.matriculeNotFound);
        return;
      }
      startTransition(async () => {
        const result = await checkOutAction({
          branch_id: branch.id,
          matricule: parsed,
        });
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        setAndStore(null);
        setMatricule("");
        toast.success(d.checkoutSuccess);
        router.refresh();
      });
      return;
    }

    const emp = employees.find((e) => e.matricule === parsed && e.is_active);
    if (!emp) {
      toast.error(d.matriculeNotFound);
      return;
    }
    startTransition(async () => {
      const result = await checkInAction({
        branch_id: branch.id,
        matricule: emp.matricule,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setAndStore({ matricule: emp.matricule, name: emp.name });
      setMatricule("");
      toast.success(d.checkinSuccess);
      router.refresh();
    });
  }

  function onLogout() {
    startTransition(async () => {
      await signOut();
    });
  }

  const presentToday = todayAttendance.filter((row) => !row.last_logout).length;

  const [pendingProduct, setPendingProduct] =
    useState<BranchHomeProduct | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selling, setSelling] = useState(false);

  return (
    <div className="grid gap-6">
      {branch ? (
        <>
          {/* ── Hero ───────────────────────────────────────────────────── */}
          <section className="animate-fade-in-up shadow-lifted relative overflow-hidden rounded-3xl border border-white/10">
            <div className="absolute inset-0 bg-[url('/background.png')] bg-cover bg-center" />
            <div className="from-primary via-primary/90 to-primary/60 absolute inset-0 bg-gradient-to-l" />
            <div className="pointer-events-none absolute -end-16 -top-16 size-52 rounded-full bg-white/10" />
            <div className="pointer-events-none absolute -bottom-24 -start-12 size-64 rounded-full bg-white/10" />

            <div className="relative p-5 text-white sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/15 text-lg font-bold backdrop-blur">
                    {(userName || userEmail || "؟").trim().slice(0, 2)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm text-white/70">{d.greeting}</p>
                    <h1 className="font-heading truncate text-2xl font-bold">
                      {userName || userEmail}
                    </h1>
                    <p
                      dir="ltr"
                      className="mt-0.5 flex items-center gap-1.5 text-start text-sm text-white/75"
                    >
                      <Mail className="size-3.5 shrink-0" />
                      <span className="truncate">{userEmail}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium backdrop-blur">
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        currentlyActive ? "bg-emerald-400" : "bg-white/50"
                      )}
                    />
                    {currentlyActive
                      ? currentlyActive.name
                      : d.noActiveEmployee}
                  </span>
                  <img
                    src="/logo.png"
                    alt="Logo"
                    className="hidden size-12 rounded-2xl sm:block"
                  />
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-2xl bg-white/10 p-3 backdrop-blur">
                  <p className="flex items-center gap-1.5 text-xs text-white/70">
                    <Wallet className="size-3.5" />
                    {d.cashTitle}
                  </p>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {formatMoney(dict, branch.cash_balance ?? 0)}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 p-3 backdrop-blur">
                  <p className="flex items-center gap-1.5 text-xs text-white/70">
                    <UserCheck className="size-3.5" />
                    {d.presentToday}
                  </p>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {presentToday}
                    <span className="text-sm font-normal text-white/60">
                      {" / "}
                      {employees.length}
                    </span>
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 p-3 backdrop-blur">
                  <p className="flex items-center gap-1.5 text-xs text-white/70">
                    <Store className="size-3.5" />
                    {d.branchLabel}
                  </p>
                  <p className="mt-1 truncate text-base font-semibold">
                    {branch.name}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* ── Quick actions ──────────────────────────────────────────── */}
          <section className="grid gap-3">
            <div className="flex items-end justify-between gap-3">
              <h2 className="font-heading text-lg font-semibold">
                {d.quickActions}
              </h2>
              <p className="text-muted-foreground text-xs">{d.subtitle}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <QuickAction
                href="/branch/orders/new"
                icon={PlusCircle}
                title={d.newOrder}
                hint={d.newOrderDesc}
                primary
              />
              <QuickAction
                href="/branch/orders"
                icon={ShoppingBag}
                title={d.viewOrders}
                hint={d.navOrdersDesc}
              />
              {customersEnabled ? (
                <QuickAction
                  href="/branch/customers"
                  icon={Users}
                  title={d.navCustomers}
                  hint={d.navCustomersDesc}
                />
              ) : null}
              {productsEnabled ? (
                <QuickAction
                  href="/branch/products"
                  icon={Package}
                  title={d.navProducts}
                  hint={d.productsQuickHint}
                />
              ) : null}
            </div>
          </section>

          {/* ── Attendance + products ─────────────────────────────────── */}
          <div
            className={cn(
              "grid gap-5",
              productsEnabled && "lg:grid-cols-2 lg:items-start"
            )}
          >
            <Card className="gap-0 overflow-hidden py-0">
              <div className="from-success/10 flex items-center gap-3 border-b bg-gradient-to-br to-transparent p-4">
                <span className="bg-success/10 text-success grid size-10 shrink-0 place-items-center rounded-xl">
                  {currentlyActive ? (
                    <CheckCircle2 className="size-5" />
                  ) : (
                    <UserRoundPlus className="size-5" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="font-heading font-semibold">
                    {currentlyActive ? d.exitTitle : d.enterTitle}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {currentlyActive
                      ? currentlyActive.name
                      : d.activeEmployeeLabel}
                  </p>
                </div>
                <Badge
                  variant={currentlyActive ? "success" : "secondary"}
                  className="ms-auto"
                >
                  {currentlyActive ? d.exit : d.enter}
                </Badge>
              </div>

              <CardContent className="grid gap-3 p-4">
                {currentlyActive ? (
                  <div className="bg-success/5 border-success/20 flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
                    <UserCheck className="text-success size-4 shrink-0" />
                    <span className="font-medium">{currentlyActive.name}</span>
                    <span className="text-muted-foreground text-xs">
                      · {currentlyActive.matricule}
                    </span>
                  </div>
                ) : null}

                <form onSubmit={submitCheckin} className="grid gap-2.5">
                  <Input
                    value={matricule}
                    onChange={(e) => setMatricule(e.target.value)}
                    placeholder={d.matriculePlaceholder}
                    inputMode="numeric"
                    maxLength={5}
                    dir="ltr"
                    className="h-12 text-center text-lg tracking-[0.4em] tabular-nums"
                    autoComplete="off"
                  />
                  <Button
                    type="submit"
                    size="lg"
                    disabled={pending}
                    variant={currentlyActive ? "outline" : "success"}
                    className="h-11"
                  >
                    {pending ? (
                      <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    ) : currentlyActive ? (
                      d.exit
                    ) : (
                      d.enter
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {productsEnabled ? (
              <section className="grid gap-3">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-lg font-semibold">
                      {d.productsTitle}
                    </h2>
                    <p className="text-muted-foreground text-xs">
                      {d.productsQuickHint}
                    </p>
                  </div>
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/branch/products">
                      {d.navProducts}
                      <ArrowUpRight className="size-3.5" />
                    </Link>
                  </Button>
                </div>

                {products.length === 0 ? (
                  <Card>
                    <CardContent className="text-muted-foreground flex items-center justify-center gap-2 py-10 text-sm">
                      <Package className="size-5" />
                      {d.productsEmpty}
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid max-h-[28rem] gap-3 overflow-y-auto pe-1 sm:grid-cols-2">
                    {products.map((p) => {
                      const available = p.quantity > 0 && !!currentlyActive;
                      return (
                        <div
                          key={p.id}
                          className="shadow-card overflow-hidden rounded-2xl border bg-card"
                        >
                          {p.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.photo_url}
                              alt={p.name}
                              className="h-32 w-full object-cover"
                            />
                          ) : (
                            <div className="bg-muted text-muted-foreground grid h-32 w-full place-items-center">
                              <Package className="size-6" />
                            </div>
                          )}
                          <div className="grid gap-2 p-3">
                            <div className="flex items-start justify-between gap-2">
                              <p className="line-clamp-2 text-sm font-medium">
                                {p.name}
                              </p>
                              <Badge
                                variant={
                                  p.quantity > 0 ? "secondary" : "destructive"
                                }
                                className="shrink-0"
                              >
                                {p.quantity > 0
                                  ? `${d.stockLabel} ${p.quantity}`
                                  : d.outOfStock}
                              </Badge>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold tabular-nums">
                                {formatMoney(dict, p.price)}
                              </span>
                              <Button
                                size="sm"
                                disabled={!available}
                                onClick={() => {
                                  setPendingProduct(p);
                                  setConfirmOpen(true);
                                }}
                              >
                                {d.sell}
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            ) : null}
          </div>
        </>
      ) : (
        <Card>
          <CardContent className="grid place-items-center gap-2 py-10 text-center">
            <Store className="text-muted-foreground size-8" />
            <p className="text-muted-foreground text-sm">{d.noBranchAssigned}</p>
            <Link href="/branch" className="text-sm underline">
              {d.backToHome}
            </Link>
          </CardContent>
        </Card>
      )}

      <Dialog
        open={confirmOpen}
        onOpenChange={(o) => {
          if (!o && !selling) {
            setConfirmOpen(false);
            setPendingProduct(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{d.confirmSaleTitle}</DialogTitle>
            <DialogDescription>
              {pendingProduct
                ? d.confirmSaleDescription
                    .replace("{name}", pendingProduct.name)
                    .replace("{price}", formatMoney(dict, pendingProduct.price))
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              disabled={selling}
              onClick={() => {
                setConfirmOpen(false);
                setPendingProduct(null);
              }}
            >
              {d.cancel}
            </Button>
            <Button
              disabled={selling}
              onClick={async () => {
                if (!pendingProduct) return;
                setSelling(true);
                const r = await createProductSaleAction({
                  items: [{ product_id: pendingProduct.id, quantity: 1 }],
                });
                setSelling(false);
                if (!r.ok) {
                  toast.error(r.error);
                  return;
                }
                toast.success(d.soldSuccess);
                setConfirmOpen(false);
                setPendingProduct(null);
                router.refresh();
              }}
            >
              {selling ? (
                <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : null}
              {d.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{d.logoutTitle}</AlertDialogTitle>
            <AlertDialogDescription>{d.logoutDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{d.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={onLogout} disabled={pending}>
              {d.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
