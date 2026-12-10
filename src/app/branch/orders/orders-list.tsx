"use client";

import Link from "next/link";
import {
  Search,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  MessageCircle,
  Smartphone,
  Truck,
  ShoppingBag,
  Receipt,
  ListFilter,
  FilterX,
  Settings2,
  Clock,
  SlidersHorizontal,
} from "lucide-react";
import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useTransition,
} from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { BranchPageHeader } from "@/components/branch/page-header";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import {
  readNotifyPref,
  saveNotifyPref,
  buildSmsUrl,
  buildWhatsAppUrl,
  type NotifyMethod,
} from "@/lib/order-notification";

import {
  listOrdersAction,
  markOrderFinishedAction,
  warnCustomerAction,
  type OrderListItem as Order,
  type OrdersFilters,
  type OrdersListResult,
} from "@/actions/orders";

import { OrderCard } from "./order-card";
import { OrderDetailDialog } from "./order-detail-dialog";
import { WarnCustomerDialog } from "./warn-customer-dialog";
import { FinishOrderDialog } from "./finish-order-dialog";
import { regularizePhone, storageWarningAmount } from "./order-utils";

type OrdersData = Extract<OrdersListResult, { ok: true }>;

function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;

  
}

export function OrdersList({
  dict,
  initialData,
  branchId,
  employeeId,
  employeePhones,
  canAddOrder,
  features = [],
}: {
  dict: Dict;
  initialData: OrdersData;
  branchId: string;
  employeeId: string;
  employeePhones: Record<string, string | null>;
  canAddOrder: boolean;
  features?: string[];
}) {
  const o = dict.orders;
  const lateEnabled = features.includes("pickup_scheduling");
  const deliveryEnabled = features.includes("delivery");

  const handleAddOrderClick = (e: { preventDefault: () => void }) => {
    if (!canAddOrder) {
      e.preventDefault();
      toast.error(o.matriculeRequiredAlert);
    }
  };

  // ── Server-driven list state ──
  const [data, setData] = useState<OrdersData>(initialData);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(initialData.page);
  const [filters, setFilters] = useState<OrdersFilters>({});
  const debouncedFilters = useDebouncedValue(filters);

  const updateFilter = <K extends keyof OrdersFilters>(
    key: K,
    value: OrdersFilters[K]
  ) => {
    setFilters((f) => ({ ...f, [key]: value }));
    // Every filter change restarts from the first page.
    setCurrentPage(1);
  };

  const activeFilterCount = Object.entries(filters).filter(
    ([key, v]) => key !== "page" && v !== undefined && v !== "" && v !== false
  ).length;
  const hasActiveFilters = activeFilterCount > 0;
  const resetFilters = () => {
    setFilters({});
    setCurrentPage(1);
  };
  const [showFilters, setShowFilters] = useState(true);

  const requestId = useRef(0);
  const isFirstRun = useRef(true);

  const load = useCallback(async (f: OrdersFilters, page: number) => {
    const id = ++requestId.current;
    setLoading(true);
    const res = await listOrdersAction({ ...f, page });
    if (id !== requestId.current) return; // a newer request superseded this one
    setLoading(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setData(res);
    setCurrentPage(res.page);
  }, []);

  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return; // initial data comes from the server
    }
    void load(debouncedFilters, currentPage);
  }, [debouncedFilters, currentPage, load]);

  const reload = () => load(debouncedFilters, currentPage);

  // ── Dialog / action state ──
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [toWarn, setToWarn] = useState<Order | null>(null);
  const [warning, setWarning] = useState(false);
  const [warnLang, setWarnLang] = useState<"ar" | "fr">(
    dict.locale === "fr" ? "fr" : "ar"
  );
  const [finishing, setFinishing] = useState(false);
  const [toFinish, setToFinish] = useState<Order | null>(null);
  const [toSms, setToSms] = useState<Order | null>(null);
  const [sendingSms, setSendingSms] = useState(false);
  const [warnSms, setWarnSms] = useState(false);
  const [prefOpen, setPrefOpen] = useState(false);
  const startTransition = useTransition()[1];

  const handleMarkFinished = (order: Order) => {
    startTransition(async () => {
      setFinishing(true);
      const result = await markOrderFinishedAction({
        id: order.id,
        branch_id: branchId,
      });
      setFinishing(false);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success(o.finishedSuccess);
      setDetailOrder(null);
      setToFinish(null);
      await reload();
    });
  };

  const handleWarn = () => {
    if (!toWarn) return;
    startTransition(async () => {
      setWarning(true);
      const result = await warnCustomerAction({
        id: toWarn.id,
        branch_id: branchId,
      });
      setWarning(false);

      if (!result.ok) {
        toast.error(result.error);
        setToWarn(null);
        return;
      }

      toast.success(o.warnRecorded);
      setToWarn(null);
      await reload();
    });
  };

  const recordWarn = async (order: Order) => {
    const result = await warnCustomerAction({
      id: order.id,
      branch_id: branchId,
    });
    if (!result.ok) toast.error(result.error);
  };

  // Send the 30-day warning message via WhatsApp, then mark the customer warned.
  const handleWarnWhatsApp = () => {
    if (!toWarn || warning) return;
    const phone = toWarn.customers?.phone;
    if (!phone) {
      toast.error(o.smsSendFailed);
      return;
    }
    setWarning(true);
    startTransition(async () => {
      window.location.href = buildWhatsAppUrl(
        regularizePhone(phone),
        warnBody(toWarn!)
      );
      await new Promise((resolve) => setTimeout(resolve, 800));
      await recordWarn(toWarn!);
      setWarning(false);
      toast.success(o.warnSentWhatsApp);
      setToWarn(null);
      await reload();
    });
  };

  // Send the 30-day warning message via SMS, then mark the customer warned.
  const handleWarnSms = () => {
    if (!toWarn || warning) return;
    const phone = toWarn.customers?.phone;
    if (!phone) {
      toast.error(o.smsSendFailed);
      setWarnSms(false);
      return;
    }
    setWarning(true);
    startTransition(async () => {
      try {
        const url = buildSmsUrl(regularizePhone(phone), warnBody(toWarn!));
        window.location.href = url;
        await new Promise((resolve) => setTimeout(resolve, 450));
        await recordWarn(toWarn!);
        toast.success(o.warnSentSms);
        setWarnSms(false);
        setToWarn(null);
        await reload();
      } finally {
        setWarning(false);
      }
    });
  };

  const smsBody = (order: Order) =>
    o.smsReadyMessage
      .replace("{number}", order.order_number.toString())
      .replace("{total}", formatMoney(dict, order.total_price))
      .replace("{currency}", o.currency);

  const warnBody = (order: Order, lang: "ar" | "fr" = warnLang) =>
    (lang === "ar" ? o.warnMessageAr : o.warnMessageFr)
      .replace("{number}", order.order_number.toString())
      .replace("{days}", String(order.days_old))
      .replace("{amount}", String(storageWarningAmount(order.days_old)))
      .replace("{currency}", o.currency);

  const handleSendSms = () => {
    if (!toSms || sendingSms) return;
    const phone = toSms.customers?.phone;
    if (!phone) {
      toast.error(o.smsSendFailed);
      setToSms(null);
      return;
    }

    setSendingSms(true);
    startTransition(async () => {
      try {
        const url = buildSmsUrl(regularizePhone(phone), smsBody(toSms));
        window.location.href = url;
        await new Promise((resolve) => setTimeout(resolve, 450));
        toast.success(o.smsSentSuccess);
        setToSms(null);
      } catch {
        toast.error(o.smsSendFailed);
      } finally {
        setSendingSms(false);
      }
    });
  };

  return (
    <div className="grid gap-5">
      <BranchPageHeader
        icon={ShoppingBag}
        title={o.title}
        description={o.description}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              className="text-muted-foreground"
              onClick={() => void reload()}
              disabled={loading}
              title={o.refresh}
            >
              {loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              <span className="hidden sm:inline">{o.refresh}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-muted-foreground"
              onClick={() => setPrefOpen(true)}
              title={o.notifyPrefTitle}
            >
              <Settings2 />
              <span className="hidden sm:inline">{o.notifyPrefTitle}</span>
            </Button>
            <Link href="/branch/orders/new" onClick={handleAddOrderClick}>
              <Button size="lg">
                <Plus />
                {o.add}
              </Button>
            </Link>
          </>
        }
      />

      {data.total === 0 && !hasActiveFilters && !loading ? (
        <Card>
          <EmptyState
            icon={ShoppingBag}
            title={o.empty}
            description={o.emptyAction}
            action={
              <Link href="/branch/orders/new" onClick={handleAddOrderClick}>
                <Button>
                  <Plus />
                  {o.add}
                </Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <Card>
          <CardContent className="space-y-4">
            <div className="grid gap-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                {/* One input: customer name, phone or customer number */}
                <div className="relative flex-1">
                  <Search className="text-muted-foreground absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                  <Input
                    placeholder={o.searchPlaceholder}
                    value={filters.search ?? ""}
                    onChange={(e) => updateFilter("search", e.target.value)}
                    className="bg-background/40 h-10 ps-9"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant={
                      showFilters || hasActiveFilters ? "default" : "outline"
                    }
                    className="h-10 flex-1 sm:flex-none"
                    onClick={() => setShowFilters((value) => !value)}
                    aria-expanded={showFilters}
                  >
                    <SlidersHorizontal />
                    {showFilters ? o.hideFilters : o.showFilters}
                    {activeFilterCount > 0 ? (
                      <Badge variant="secondary" className="ms-1">
                        {activeFilterCount}
                      </Badge>
                    ) : null}
                  </Button>
                  {hasActiveFilters ? (
                    <Button
                      variant="ghost"
                      className="text-destructive hover:text-destructive h-10"
                      onClick={resetFilters}
                    >
                      <FilterX />
                      <span className="hidden sm:inline">{o.resetFilters}</span>
                    </Button>
                  ) : null}
                </div>
              </div>

              {showFilters ? (
                <div className="bg-muted/30 grid gap-3 rounded-xl border p-3">
                  <p className="text-muted-foreground text-xs">
                    {o.filtersHint}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="number"
                      inputMode="numeric"
                      placeholder={o.orderNumberFilter}
                      value={filters.orderNumber ?? ""}
                      onChange={(e) =>
                        updateFilter("orderNumber", e.target.value)
                      }
                      className="h-9 w-full sm:w-40"
                    />
                    <Input
                      placeholder={o.basketFilter}
                      value={filters.basket ?? ""}
                      onChange={(e) => updateFilter("basket", e.target.value)}
                      className="h-9 w-full sm:w-40"
                    />
                    <Input
                      placeholder={o.serialFilter}
                      value={filters.serial ?? ""}
                      onChange={(e) => updateFilter("serial", e.target.value)}
                      className="h-9 w-full sm:w-40"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-2">
                      <label className="text-muted-foreground text-xs">
                        {o.dateFrom}
                      </label>
                      <Input
                        type="date"
                        value={filters.dateFrom ?? ""}
                        onChange={(e) =>
                          updateFilter("dateFrom", e.target.value)
                        }
                        className="h-9 w-40"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-muted-foreground text-xs">
                        {o.dateTo}
                      </label>
                      <Input
                        type="date"
                        value={filters.dateTo ?? ""}
                        onChange={(e) => updateFilter("dateTo", e.target.value)}
                        className="h-9 w-40"
                      />
                    </div>
                    <Button
                      variant={filters.oldOnly ? "default" : "outline"}
                      size="sm"
                      className="h-9"
                      onClick={() => updateFilter("oldOnly", !filters.oldOnly)}
                    >
                      <ListFilter />
                      {o.oldFilter}
                    </Button>
                    {deliveryEnabled ? (
                      <Button
                        variant={filters.deliveryOnly ? "default" : "outline"}
                        size="sm"
                        className="h-9"
                        onClick={() =>
                          updateFilter("deliveryOnly", !filters.deliveryOnly)
                        }
                      >
                        <Truck />
                        {o.deliveryOnlyFilter}
                      </Button>
                    ) : null}
                    {lateEnabled ? (
                      <Button
                        variant={filters.lateOnly ? "default" : "outline"}
                        size="sm"
                        className="h-9"
                        onClick={() =>
                          updateFilter("lateOnly", !filters.lateOnly)
                        }
                      >
                        <Clock />
                        {o.lateFilter}
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-muted-foreground text-sm">
                {o.resultsCount.replace("{count}", String(data.total))}
              </p>
              {loading ? (
                <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
                  <Loader2 className="size-3.5 animate-spin" />
                </span>
              ) : null}
            </div>

            {data.orders.length === 0 && !loading ? (
              <EmptyState
                icon={hasActiveFilters ? Search : Receipt}
                title={o.noResults}
                className="py-10"
              />
            ) : (
              <div
                className={cn(
                  "grid gap-2.5",
                  loading && "opacity-60 transition-opacity"
                )}
              >
                {data.orders.map((order) => (
                  <OrderCard
                    key={order.id}
                    dict={dict}
                    order={order}
                    lateEnabled={lateEnabled}
                    smsBody={smsBody(order)}
                    onOpen={() => setDetailOrder(order)}
                    onWarn={() => setToWarn(order)}
                    onFinish={() => setToFinish(order)}
                    onSms={() => setToSms(order)}
                  />
                ))}
              </div>
            )}

            {data.totalPages > 1 ? (
              <div className="flex items-center justify-between">
                <p className="text-muted-foreground text-sm">
                  {o.pageOf
                    .replace("{current}", currentPage.toString())
                    .replace("{total}", data.totalPages.toString())}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1 || loading}
                  >
                    <ChevronRight />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() =>
                      setCurrentPage((p) => Math.min(data.totalPages, p + 1))
                    }
                    disabled={currentPage >= data.totalPages || loading}
                  >
                    <ChevronLeft />
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      <WarnCustomerDialog
        dict={dict}
        order={toWarn}
        warning={warning}
        warnLang={warnLang}
        warnBody={toWarn ? warnBody(toWarn, warnLang) : ""}
        onClose={() => setToWarn(null)}
        onLangChange={setWarnLang}
        onWhatsApp={handleWarnWhatsApp}
        onSms={() => setWarnSms(true)}
        onConfirm={handleWarn}
      />

      <AlertDialog
        open={warnSms}
        onOpenChange={(open) => !open && !warning && setWarnSms(false)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Smartphone className="size-5 text-primary" />
              {o.sendSms}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {o.smsConfirmDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {toWarn ? (
            <div className="grid gap-1.5">
              <div className="grid gap-1.5 rounded-xl border bg-muted/50 p-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">{o.customer}</span>
                  <span className="font-medium break-words text-end">
                    {toWarn.customers?.name ?? o.customerIdRequired}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-1.5">
                  <span className="text-muted-foreground">
                    {o.notifyPhoneLabel}
                  </span>
                  <span dir="ltr" className="font-medium tabular-nums text-end">
                    {toWarn.customers?.phone}
                  </span>
                </div>
              </div>
              <div className="rounded-xl border bg-muted/50 p-3 text-xs leading-relaxed">
                {warnBody(toWarn)}
              </div>
            </div>
          ) : null}

          <AlertDialogFooter className="flex-row gap-2 sm:flex-row sm:justify-end">
            <AlertDialogCancel disabled={warning}>{o.cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant="success"
              className="bg-violet-600 text-white shadow-violet-600/25 hover:bg-violet-700 hover:text-white"
              disabled={warning}
              onClick={handleWarnSms}
            >
              {warning ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Smartphone />
              )}
              {warning ? o.smsSending : o.smsConfirmSend}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <FinishOrderDialog
        dict={dict}
        order={toFinish}
        finishing={finishing}
        onClose={() => setToFinish(null)}
        onConfirm={() => {
          if (toFinish) handleMarkFinished(toFinish);
        }}
      />

      <AlertDialog
        open={toSms !== null}
        onOpenChange={(open) => !open && !sendingSms && setToSms(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Smartphone className="size-5 text-primary" />
              {o.sendSms}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {o.smsConfirmDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {toSms ? (
            <div className="grid gap-1.5 rounded-xl border bg-muted/50 p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{o.customer}</span>
                <span className="font-medium break-words text-end">
                  {toSms.customers?.name ?? o.customerIdRequired}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-1.5">
                <span className="text-muted-foreground">
                  {o.notifyPhoneLabel}
                </span>
                <span dir="ltr" className="font-medium tabular-nums text-end">
                  {toSms.customers?.phone}
                </span>
              </div>
            </div>
          ) : null}
          <AlertDialogFooter className="flex-row gap-2 sm:flex-row sm:justify-end">
            <AlertDialogCancel disabled={sendingSms}>{o.cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant="success"
              className="bg-violet-600 text-white shadow-violet-600/25 hover:bg-violet-700 hover:text-white"
              disabled={sendingSms}
              onClick={handleSendSms}
            >
              {sendingSms ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Smartphone />
              )}
              {sendingSms ? o.smsSending : o.smsConfirmSend}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <OrderDetailDialog
        dict={dict}
        order={detailOrder}
        lateEnabled={lateEnabled}
        finishing={finishing}
        smsBody={detailOrder ? smsBody(detailOrder) : ""}
        employeePhone={
          detailOrder?.employees
            ? employeePhones[detailOrder.employees.name] ?? null
            : null
        }
        onClose={() => setDetailOrder(null)}
        onMarkFinished={() => {
          if (!detailOrder) return;
          setDetailOrder(null);
          setToFinish(detailOrder);
        }}
        onWarn={() => {
          if (!detailOrder) return;
          setDetailOrder(null);
          setToWarn(detailOrder);
        }}
      />

      <Dialog open={prefOpen} onOpenChange={setPrefOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="size-5 text-primary" />
              {o.notifyPrefTitle}
            </DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">{o.notifyPrefDescription}</p>
          <div className="grid gap-2">
            {(
              [
                { value: null, label: o.notifyPrefAsk },
                { value: "whatsapp" as const, label: o.notifyPrefWhatsapp },
                { value: "sms" as const, label: o.notifyPrefSms },
              ] as Array<{ value: NotifyMethod | null; label: string }>
            ).map((opt) => {
              const active = readNotifyPref(employeeId) === opt.value;
              return (
                <Button
                  key={opt.label}
                  type="button"
                  variant={active ? "default" : "outline"}
                  size="lg"
                  className="justify-start"
                  onClick={() => {
                    saveNotifyPref(employeeId, opt.value);
                    toast.success(o.notifyPrefSaved);
                    setPrefOpen(false);
                  }}
                >
                  {opt.value === "whatsapp" ? (
                    <MessageCircle className="size-4 text-[#25D366]" />
                  ) : opt.value === "sms" ? (
                    <Smartphone className="size-4 text-primary" />
                  ) : null}
                  {opt.label}
                </Button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

