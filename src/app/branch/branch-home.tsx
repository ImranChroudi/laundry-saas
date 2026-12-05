"use client";

import {
  ArrowUpLeft,
  ChevronLeft,
  LogOut,
  Mail,
  PlusCircle,
  ShoppingBag,
  Store,
  User,
  UserCheck,
  UserRoundPlus,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { checkInAction, checkOutAction } from "@/actions/attendance";
import { createProductSaleAction } from "@/actions/orders";
import { useRouter } from "next/navigation";
import { useSignOut } from "@/components/auth/use-sign-out";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { cn } from "cn";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
    <div className="grid gap-5">
      {branch ? (
        <div
          className={
            productsEnabled ? "grid gap-6 md:grid-cols-2" : "grid gap-6"
          }
        >
          {/* Products side (fast access) */}
          {productsEnabled ? (
            <section className="space-y-3 max-h-[70vh] overflow-y-scroll">
            <h2 className="text-lg font-semibold">المنتجات (وصول سريع)</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {products.map((p) => (
                <Card
                  key={p.id}
                  className="transition-shadow hover:shadow-card-hover"
                >
                  <CardContent className="p-0 items-center gap-3">
                    {p.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.photo_url}
                        alt={p.name}
                        className="min-w-full min-h-[200px] max-h-[200px] rounded object-cover"
                      />
                    ) : (
                      <div className="grid min-w-full min-h-[200px] max-h-[200px] place-items-center rounded bg-muted text-xs">
                        —
                      </div>
                    )}
                    <div className="flex-1">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-sm text-muted-foreground" dir="ltr">
                        {formatMoney(dict, p.price)} · المخزون: {p.quantity}
                      </p>
                    </div>
                    <Button
                      size="lg"
                      className="w-full mt-3 py-3"
                      disabled={p.quantity <= 0 || !currentlyActive}
                      onClick={() => {
                        setPendingProduct(p);
                        setConfirmOpen(true);
                      }}
                    >
                      بيع
                    </Button>
                  </CardContent>
                </Card>
              ))}
              {products.length === 0 ? (
                <p className="text-sm text-muted-foreground">لا توجد منتجات</p>
              ) : null}
            </div>
            </section>
          ) : null}

          {/* Actions side */}
          <section className="space-y-4">
            <header className="animate-fade-in-up relative overflow-hidden rounded-3xl bg-[url('/background.png')] bg-cover bg-center p-6 text-white shadow-lifted sm:p-8 before:absolute before:inset-0 before:bg-gradient-to-l before:from-primary/90 before:via-primary/60 before:to-transparent before:rounded-3xl">
              <div className="pointer-events-none absolute -top-16 -end-16 size-52 rounded-full bg-white/10" />
              <div className="pointer-events-none absolute -bottom-24 -start-12 size-64 rounded-full bg-white/10" />
              <div className="pointer-events-none absolute top-1/3 start-1/3 size-2 rounded-full bg-white/40" />
              <div className="pointer-events-none absolute bottom-10 end-1/4 size-1.5 rounded-full bg-white/40" />

              <div className="relative flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm capitalize text-white/70">
                    {d.greeting}
                  </p>
                  <h1 className="font-heading text-2xl font-bold">
                    {userName}
                  </h1>
                  <p
                    className="flex items-center gap-1.5 text-sm text-white/80"
                    dir="ltr"
                  >
                    <Mail className="size-3.5" />
                    {userEmail}
                  </p>
                </div>

                <div className="flex items-center justify-center">
                  <img
                    src="/logo.png"
                    alt="Logo"
                    className="h-16 w-auto rounded-full"
                  />
                </div>
              </div>

              <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
                <span className="flex items-center gap-2 text-sm text-white/90">
                  <UserCheck className="size-4" />
                  {d.activeEmployeeLabel}
                </span>
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      currentlyActive ? "bg-emerald-400" : "bg-white/50",
                    )}
                  />
                  {currentlyActive ? currentlyActive.name : d.noActiveEmployee}
                </span>
              </div>
            </header>
            <div className="grid grid-cols-2 gap-2">
              <Card className="bg-gradient-to-br from-primary/5 to-transparent">
                <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Wallet className="size-5" />
                  </span>
                  <CardTitle className="text-sm text-muted-foreground font-medium">
                    {d.cashTitle}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tabular-nums">
                    {formatMoney(dict, branch?.cash_balance ?? 0)}
                  </p>
                </CardContent>
              </Card>

              <Link href="/branch/orders/new" className="group h-full">
                <Card className="border-primary/30 bg-primary/5 transition-all hover:shadow-card-hover group-hover:-translate-y-0.5">
                  <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/20">
                      <PlusCircle className="size-5" />
                    </span>
                    <CardTitle className="text-base">{d.newOrder}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex items-center justify-between">
                    <p className="text-muted-foreground text-sm">
                      {d.newOrderDesc}
                    </p>
                    <ChevronLeft className="text-muted-foreground size-4 transition-transform group-hover:-translate-x-0.5" />
                  </CardContent>
                </Card>
              </Link>
            </div>
            <Card className="bg-gradient-to-br from-success/5 to-transparent">
              <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-3">
                <span className="grid size-10 place-items-center rounded-xl bg-success/10 text-success">
                  {currentlyActive ? (
                    <UserCheck className="size-5" />
                  ) : (
                    <UserRoundPlus className="size-5" />
                  )}
                </span>
                <CardTitle className="text-sm text-muted-foreground font-medium">
                  {currentlyActive ? d.exitTitle : d.enterTitle}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={submitCheckin} className="grid gap-2.5">
                  <Input
                    value={matricule}
                    onChange={(e) => setMatricule(e.target.value)}
                    placeholder={d.matriculePlaceholder}
                    inputMode="numeric"
                    maxLength={5}
                    dir="ltr"
                    className="text-center tracking-widest"
                    autoComplete="off"
                  />
                  <Button
                    type="submit"
                    disabled={pending}
                    variant={currentlyActive ? "outline" : "success"}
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
          </section>
        </div>
      ) : (
        <Card>
          <CardContent className="grid place-items-center gap-2 py-10 text-center">
            <Store className="text-muted-foreground size-8" />
            <p className="text-muted-foreground text-sm">
              {d.noBranchAssigned}
            </p>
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
            <DialogTitle>تأكيد البيع</DialogTitle>
            <DialogDescription>
              {pendingProduct
                ? `بيع ${pendingProduct.name} بسعر ${formatMoney(dict, pendingProduct.price)}؟`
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
              إلغاء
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
                toast.success("تم البيع");
                setConfirmOpen(false);
                setPendingProduct(null);
                router.refresh();
              }}
            >
              {selling ? (
                <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : null}
              تأكيد
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{d.logoutTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {d.logoutDescription}
            </AlertDialogDescription>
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
