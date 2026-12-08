"use client";

import Link from "next/link";
import {
  Search,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Eye,
  CheckCircle2,
  RefreshCw,
  Phone,
  MessageCircle,
  Smartphone,
  Globe,
  MapPin,
  ExternalLink,
  CalendarDays,
  Truck,
  ShoppingBag,
  Receipt,
  ListFilter,
  BellRing,
  TriangleAlert,
  FilterX,
  UserRound,
  ShoppingBasket,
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
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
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
import { formatCustomerNumber, formatMoney } from "@/lib/format";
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

type OrdersData = Extract<OrdersListResult, { ok: true }>;

const STATUS_VARIANTS: Record<string, "success" | "info" | "warning" | "destructive" | "outline"> = {
  pending: "warning",
  ready: "info",
  completed: "success",
  cancelled: "destructive",
};

const STATUS_STRIPES: Record<string, string> = {
  pending: "bg-warning",
  ready: "bg-info",
  completed: "bg-success",
  cancelled: "bg-destructive",
};

function orderIsFinished(status: string) {
  return status === "completed" || status === "cancelled";
}

function regularizePhone(phone: string): string {
  return phone.replace(/\s+/g, "").replace(/^\+/, "");
}

function mapsUrl(lat: number | null, lng: number | null): string | null {
  if (lat == null || lng == null) return null;
  return `https://maps.google.com/?q=${lat},${lng}`;
}

function formatDateTime(dict: Dict, iso: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(dict.branches.dateLocale || "ar-MA", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Informational storage fee: +10 DH for every extra 10-day period past day 30. */
function storageWarningAmount(days: number): number {
  if (days <= 30) return 0;
  const additionalPeriods = Math.ceil((days - 30) / 10);
  return additionalPeriods * 10;
}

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
  const [showFilters, setShowFilters] = useState(false);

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
                {data.orders.map((order) => {
                  const statusVariant =
                    STATUS_VARIANTS[order.status] ?? "outline";
                  const statusLabel =
                    (o.statuses as Record<string, string>)[order.status] ??
                    order.status;
                  const old = order.is_old;
                  const phone = order.customers?.phone;
                  const warned = order.customer_warned_at !== null;
                  return (
                    <div
                      key={order.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setDetailOrder(order)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") setDetailOrder(order);
                      }}
                      className={cn(
                        "animate-fade-in-up shadow-card hover:shadow-card-hover group relative flex cursor-pointer flex-col gap-3 overflow-hidden rounded-xl border bg-card p-4 transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        old ? "border-destructive/40" : "hover:border-primary/25"
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "absolute inset-y-0 start-0 w-1",
                          STATUS_STRIPES[order.status] ?? "bg-border"
                        )}
                      />
                      {/* HEADER: order number + customer */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="grid min-w-0">
                          <span className="font-mono text-2xl font-bold tabular-nums leading-none">
                            #{order.order_number}
                          </span>
                          <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-base font-semibold leading-snug break-words">
                            {order.customers ? order.customers.name : o.customerIdRequired}
                            {order.customers?.customer_number != null && (
                              <span
                                dir="ltr"
                                className="text-muted-foreground font-mono text-xs font-normal tabular-nums"
                              >
                                #{formatCustomerNumber(order.customers.customer_number)}
                              </span>
                            )}
                          </p>
                          {phone ? (
                            <p
                              dir="ltr"
                              className="text-muted-foreground mt-0.5 flex items-center gap-1.5 text-sm text-start"
                            >
                              <Phone className="size-3.5" />
                              {phone}
                            </p>
                          ) : (
                            <p className="text-muted-foreground mt-0.5 flex items-center gap-1.5 text-sm">
                              <Phone className="size-3.5" />
                              {o.noPhone}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Badge variant={statusVariant}>{statusLabel}</Badge>
                          {order.source === "online" ? (
                            <Badge variant="info" className="gap-1">
                              <Globe className="size-3" />
                              {o.onlineOrder}
                            </Badge>
                          ) : null}
                          <Badge variant={order.paid ? "success" : "secondary"}>
                            {order.paid ? o.paid : o.unpaid}
                          </Badge>
                          {lateEnabled && order.is_late ? (
                            <Badge variant="destructive" className="gap-1">
                              <Clock className="size-3" />
                              {o.late}
                            </Badge>
                          ) : null}
                          {old ? (
                            <Badge variant="destructive" className="gap-1">
                              <TriangleAlert className="size-3" />
                              {o.daysOld.replace("{days}", String(order.days_old))}
                            </Badge>
                          ) : null}
                          {warned && !old ? (
                            <Badge variant="destructive" className="gap-1">
                              <BellRing className="size-3" />
                              {o.warnedOn}
                            </Badge>
                          ) : null}
                        </div>
                      </div>

                      {/* CONTENT: key order info */}
                      <div className="grid gap-1.5 rounded-xl border bg-muted/40 p-3 text-sm">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-muted-foreground flex items-center gap-1.5">
                            <ShoppingBasket className="size-3.5" />
                            {o.basketsLabel}
                          </span>
                          <span className="font-medium tabular-nums">
                            {(order.order_items ?? [])
                              .flatMap((item) => item.basket_numbers ?? [])
                              .join(", ") || "—"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-muted-foreground flex items-center gap-1.5">
                            <CalendarDays className="size-3.5" />
                            {o.createdAt}
                          </span>
                          <span className="font-medium tabular-nums">
                            {new Date(order.created_at).toLocaleDateString(
                              dict.branches.dateLocale || "ar-MA",
                              {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                              }
                            )}
                          </span>
                        </div>
                        {lateEnabled && order.pickup_at ? (
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-muted-foreground flex items-center gap-1.5">
                              <Clock className="size-3.5" />
                              {o.pickupInfo}
                            </span>
                            <span
                              className={
                                order.is_late
                                  ? "text-destructive font-medium tabular-nums"
                                  : "font-medium tabular-nums"
                              }
                            >
                              {formatDateTime(dict, order.pickup_at)}
                            </span>
                          </div>
                        ) : null}
                        <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-1.5">
                          <span className="text-muted-foreground">{o.totalAmount}</span>
                          <span className="flex items-baseline gap-1 font-bold tabular-nums">
                            {formatMoney(dict, order.total_price)}
                            <span className="text-muted-foreground text-xs font-normal">
                              {o.currency}
                            </span>
                          </span>
                        </div>
                      </div>

                      {old ? (
                        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">
                          <p className="text-destructive flex items-center gap-1.5 font-semibold">
                            <TriangleAlert className="size-4" />
                            {o.warnAmountInfo
                              .replace("{amount}", String(storageWarningAmount(order.days_old)))
                              .replace("{currency}", o.currency)}
                          </p>
                          <p className="text-muted-foreground mt-0.5 text-xs">
                            {o.warnStoragePolicy
                              .replace("{amount}", String(storageWarningAmount(order.days_old)))
                              .replace("{currency}", o.currency)}
                          </p>
                        </div>
                      ) : null}

                      {/* BOTTOM ACTION BAR */}
                      <div
                        className="flex flex-wrap items-center gap-2 border-t pt-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          variant="outline"
                          size="lg"
                          className="h-10 px-4"
                          onClick={() => setDetailOrder(order)}
                        >
                          <Eye />
                          {o.details}
                        </Button>
                        <Button variant="outline" size="lg" className="h-10 px-4" asChild>
                          <Link href={`/branch/orders/new?edit=${order.id}`}>
                            <Pencil />
                            {o.edit}
                          </Link>
                        </Button>
                        {phone ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-10 border-transparent bg-blue-600 text-white shadow-sm shadow-blue-600/25 hover:bg-blue-700 hover:text-white sm:h-9"
                              asChild
                            >
                              <a href={`tel:${phone.replace(/\s+/g, "")}`}>
                                <Phone />
                                {o.call}
                              </a>
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-10 border-transparent bg-[#25D366] text-white shadow-sm shadow-emerald-600/25 hover:bg-[#1DB954] hover:text-white sm:h-9"
                              asChild
                            >
                              <a
                                href={buildWhatsAppUrl(
                                  regularizePhone(phone),
                                  smsBody(order)
                                )}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <MessageCircle />
                                {o.whatsapp}
                              </a>
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-10 border-transparent bg-violet-600 text-white shadow-sm shadow-violet-600/25 hover:bg-violet-700 hover:text-white sm:h-9"
                              onClick={() => setToSms(order)}
                            >
                              <Smartphone />
                              {o.sendSms}
                            </Button>
                          </div>
                        ) : null}
                        {old ? (
                          <Button
                            variant={warned ? "outline" : "destructive"}
                            size="lg"
                            className="h-10 px-4"
                            onClick={() => setToWarn(order)}
                          >
                            <BellRing />
                            {warned ? o.alreadyWarnedReset : o.warnCustomer}
                          </Button>
                        ) : null}
                        {!orderIsFinished(order.status) ? (
                          <Button
                            variant="success"
                            size="lg"
                            className="h-10 px-4 bg-emerald-600 hover:bg-emerald-700 text-emerald-50"
                            onClick={() => setToFinish(order)}
                          >
                            <CheckCircle2 />
                            {o.markFinished}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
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

      <AlertDialog
        open={toWarn !== null}
        onOpenChange={(open) => !open && !warning && setToWarn(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <TriangleAlert />
              {toWarn
                ? o.warnCustomerTitle
                    .replace("{days}", String(toWarn.days_old))
                    .replace("{number}", toWarn.order_number.toString())
                : ""}
            </AlertDialogTitle>
            <AlertDialogDescription>{o.warnCustomerDescription}</AlertDialogDescription>
          </AlertDialogHeader>

          {toWarn ? (
            <div className="grid gap-2">
              <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3">
                <p className="flex items-center justify-between text-sm font-medium">
                  <span>{o.storageFee}</span>
                  <span className="text-destructive font-bold tabular-nums" dir="ltr">
                    +{storageWarningAmount(toWarn.days_old)} {o.currency}
                  </span>
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {o.warnStoragePolicy
                    .replace("{amount}", String(storageWarningAmount(toWarn.days_old)))
                    .replace("{currency}", o.currency)}
                </p>
              </div>
              <div className="grid gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-muted-foreground text-xs">
                    {o.warnLangLabel}
                  </p>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={warnLang === "ar" ? "default" : "outline"}
                      className="h-8 px-3"
                      onClick={() => setWarnLang("ar")}
                    >
                      {o.warnLangAr}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={warnLang === "fr" ? "default" : "outline"}
                      className="h-8 px-3"
                      onClick={() => setWarnLang("fr")}
                    >
                      {o.warnLangFr}
                    </Button>
                  </div>
                </div>
                <div className="rounded-xl border bg-muted/50 p-3 text-xs leading-relaxed">
                  {warnBody(toWarn)}
                </div>
              </div>
              {toWarn.customer_warned_at ? (
                <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                  <BellRing className="size-3.5" />
                  {o.warnedOn}: {formatDateTime(dict, toWarn.customer_warned_at)}
                </p>
              ) : null}
              {toWarn.customers?.phone ? (
                <div className="grid gap-2 border-t pt-2">
                  <p className="text-muted-foreground text-xs">
                    {o.warnSendHint}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={warning}
                      className="h-9 border-transparent bg-[#25D366] text-white shadow-sm shadow-emerald-600/25 hover:bg-[#1DB954] hover:text-white"
                      onClick={handleWarnWhatsApp}
                    >
                      <MessageCircle />
                      {o.whatsapp}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={warning}
                      className="h-9 border-transparent bg-violet-600 text-white shadow-sm shadow-violet-600/25 hover:bg-violet-700 hover:text-white"
                      onClick={() => setWarnSms(true)}
                    >
                      <Smartphone />
                      {o.sendSms}
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <AlertDialogFooter className="flex-row gap-2 sm:flex-row sm:justify-end">
            <AlertDialogCancel disabled={warning}>{o.cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={warning}
              onClick={handleWarn}
            >
              {warning ? <Loader2 className="animate-spin" /> : <BellRing />}
              {toWarn?.customer_warned_at ? o.alreadyWarnedReset : o.warnConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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

      <AlertDialog
        open={toFinish !== null}
        onOpenChange={(open) => !open && !finishing && setToFinish(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" />
              {toFinish
                ? o.markFinishedTitle.replace(
                    "{number}",
                    toFinish.order_number.toString()
                  )
                : ""}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {o.markFinishedDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {toFinish ? (
            <div className="grid gap-1.5 rounded-xl border bg-muted/50 p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{o.customer}</span>
                <span className="font-medium break-words text-end">
                  {toFinish.customers
                    ? toFinish.customers.name
                    : o.customerIdRequired}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-1.5">
                <span className="text-muted-foreground">{o.totalAmount}</span>
                <span className="font-bold tabular-nums" dir="ltr">
                  {formatMoney(dict, toFinish.total_price)} {o.currency}
                </span>
              </div>
            </div>
          ) : null}

          <AlertDialogFooter className="flex-row gap-2 sm:flex-row sm:justify-end">
            <AlertDialogCancel disabled={finishing}>{o.cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant="success"
              disabled={finishing}
              onClick={() => {
                if (toFinish) handleMarkFinished(toFinish);
              }}
            >
              {finishing ? (
                <Loader2 className="animate-spin" />
              ) : (
                <CheckCircle2 />
              )}
              {o.markFinished}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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

      <Dialog
        open={detailOrder !== null}
        onOpenChange={(open) => !open && setDetailOrder(null)}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          {detailOrder ? (
            <OrderDetailContent
              dict={dict}
              order={detailOrder}
              lateEnabled={lateEnabled}
              onMarkFinished={() => {
                setDetailOrder(null);
                setToFinish(detailOrder);
              }}
              finishing={finishing}
              smsBody={smsBody(detailOrder)}
              employeePhone={
                detailOrder.employees
                  ? employeePhones[detailOrder.employees.name] ?? null
                  : null
              }
              onWarn={() => {
                setDetailOrder(null);
                setToWarn(detailOrder);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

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

function OrderDetailContent({
  dict,
  order,
  lateEnabled,
  onMarkFinished,
  finishing,
  smsBody,
  employeePhone,
  onWarn,
}: {
  dict: Dict;
  order: Order;
  lateEnabled: boolean;
  onMarkFinished: () => void;
  finishing: boolean;
  smsBody: string;
  employeePhone: string | null;
  onWarn: () => void;
}) {
  const o = dict.orders;
  const statusVariant = STATUS_VARIANTS[order.status] ?? "outline";
  const statusLabel =
    (o.statuses as Record<string, string>)[order.status] ?? order.status;
  const phone = order.customers?.phone;
  const paymentLabel = (method: string | null) =>
    method === "card"
      ? o.paymentMethodCard
      : method === "other"
        ? o.paymentMethodOther
        : o.paymentMethodCash;
  const old = order.is_old;
  const warned = order.customer_warned_at !== null;
  const warningAmount = storageWarningAmount(order.days_old);

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex flex-wrap items-center gap-2 text-lg">
          <span className="font-mono">#{order.order_number}</span>
          <Badge variant={statusVariant}>{statusLabel}</Badge>
          {order.source === "online" ? (
            <Badge variant="info" className="gap-1">
              <Globe className="size-3" />
              {o.onlineOrder}
            </Badge>
          ) : null}
          <Badge variant={order.paid ? "success" : "secondary"}>
            {order.paid ? o.paid : o.unpaid}
          </Badge>
          {lateEnabled && order.is_late ? (
            <Badge variant="destructive" className="gap-1">
              <Clock className="size-3" />
              {o.late}
            </Badge>
          ) : null}
        </DialogTitle>
        <div>
          <p className="flex flex-wrap items-center gap-1.5 font-medium">
            {order.customers ? order.customers.name : o.customerIdRequired}
            {order.customers?.customer_number != null && (
              <span
                dir="ltr"
                className="text-muted-foreground font-mono text-xs tabular-nums"
              >
                #{formatCustomerNumber(order.customers.customer_number)}
              </span>
            )}
          </p>
          <p className="text-muted-foreground flex items-center gap-1 text-xs">
            <CalendarDays className="size-3.5" />
            {formatDateTime(dict, order.created_at)}
          </p>
        </div>
      </DialogHeader>

      {phone ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/50 p-3">
          <span dir="ltr" className="text-start text-sm font-medium">
            {phone}
          </span>
          <div className="ms-auto flex items-center gap-1.5">
            <Button asChild variant="outline" size="sm">
              <a href={`tel:${phone.replace(/\s+/g, "")}`}>
                <Phone />
                {o.call}
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a
                href={`https://wa.me/${regularizePhone(phone)}?text=${encodeURIComponent(smsBody)}`}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle />
                {o.whatsapp}
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a
                href={`sms:${regularizePhone(phone)}?body=${encodeURIComponent(smsBody)}`}
                title={o.sendSms}
              >
                <Smartphone />
                {o.sendSms}
              </a>
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">{o.noPhone}</p>
      )}

      {order.customer_note ? (
        <div className="border-info/40 bg-info/10 grid gap-1 rounded-xl border p-3">
          <p className="text-info flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide">
            <MessageCircle className="size-3.5" />
            {o.customerNote}
          </p>
          <p className="text-sm whitespace-pre-line">{order.customer_note}</p>
        </div>
      ) : null}

      {old ? (
        <div className="grid gap-1.5 rounded-xl border border-destructive/50 bg-destructive/10 p-3">
          <p className="text-destructive flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide">
            <TriangleAlert className="size-3.5" />
            {o.warningInfoPanel}
          </p>
          <div className="grid gap-1 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{o.daysOld.replace("{days}", String(order.days_old))}</span>
              <Badge variant="destructive">{o.oldOrder}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>{o.storageFee}</span>
              <span className="font-bold tabular-nums" dir="ltr">
                +{warningAmount} {o.currency}
              </span>
            </div>
            <p className="text-muted-foreground text-xs">{o.warnStoragePolicy.replace("{amount}", String(warningAmount)).replace("{currency}", o.currency)}</p>
            <div className="text-muted-foreground flex items-center justify-between border-t border-destructive/30 pt-1 text-xs">
              <span>{o.warnedOn}</span>
              <span className="font-medium">
                {warned
                  ? formatDateTime(dict, order.customer_warned_at)
                  : o.notWarnedYet}
              </span>
            </div>
          </div>
          {!warned ? (
            <Button variant="destructive" size="sm" onClick={onWarn} className="justify-start">
              <BellRing />
              {o.warnCustomer}
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={onWarn} className="text-destructive justify-start hover:text-destructive">
              <BellRing />
              {o.alreadyWarnedReset}
            </Button>
          )}
        </div>
      ) : null}

      <div className="grid gap-1.5">
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide">
          <ShoppingBag className="size-3.5" />
          {o.items} ({order.order_items?.length ?? 0})
        </p>
        {(order.order_items ?? []).length > 0 ? (
          <div className="grid gap-2">
            {(order.order_items ?? []).map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-lg border p-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.service_name}</p>
                  <p className="text-muted-foreground text-xs">
                    {o.orderTable.quantity}: {item.quantity}
                    {item.serial_number != null
                      ? ` · ${o.orderTable.serial}: ${item.serial_number}`
                      : ""}
                    {item.basket_numbers && item.basket_numbers.length > 0
                      ? ` · ${o.orderTable.baskets}: ${item.basket_numbers.join(", ")}`
                      : ""}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums" dir="ltr">
                  {formatMoney(dict, item.unit_price * item.quantity)}{" "}
                  <span className="text-muted-foreground text-xs font-normal">
                    {o.currency}
                  </span>
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">{o.empty}</p>
        )}
      </div>

      <div className="grid gap-1.5 rounded-xl border p-3">
        <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
          {o.orderInfo}
        </p>
        <div className="grid grid-cols-2 gap-1 text-sm">
          <span className="text-muted-foreground">{o.createdAt}</span>
          <span className="text-end">{formatDateTime(dict, order.created_at)}</span>
          {lateEnabled ? (
            <>
              <span className="text-muted-foreground">{o.pickupInfo}</span>
              <span
                className={
                  order.is_late
                    ? "text-destructive text-end font-medium"
                    : "text-end"
                }
              >
                {order.pickup_at
                  ? formatDateTime(dict, order.pickup_at)
                  : o.noPickup}
              </span>
            </>
          ) : null}
          <span className="text-muted-foreground">{o.orderNumber}</span>
          <span className="text-end font-mono">#{order.order_number}</span>
        </div>
        {order.employees ? (
          <div className="mt-1 grid grid-cols-2 gap-1 border-t border-border pt-2 text-sm">
            <span className="text-muted-foreground flex items-center gap-1">
              <UserRound className="size-3.5" />
              {o.employeeInfo}
            </span>
            <span className="text-end">{order.employees.name}</span>
            <span className="text-muted-foreground">{o.employeePhone}</span>
            <span className="text-end" dir="ltr">
              {employeePhone ? employeePhone : o.noPhone}
            </span>
          </div>
        ) : null}
      </div>

      <div className="grid gap-1.5 rounded-xl border p-3">
        <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
          {o.paymentInfo}
        </p>
        <div className="text-muted-foreground grid grid-cols-2 gap-1 text-sm">
          <span>{o.servicesTotal}</span>
          <span className="tabular-nums text-end" dir="ltr">
            {formatMoney(dict, order.subtotal)} {o.currency}
          </span>
          {order.delivery ? (
            <>
              <span>{o.deliveryPriceLabel}</span>
              <span className="tabular-nums text-end" dir="ltr">
                {formatMoney(dict, order.delivery_price)} {o.currency}
              </span>
            </>
          ) : null}
        </div>
        <Separator />
        <div className="flex items-center justify-between">
          <span className="font-medium">{o.totalAmount}</span>
          <span className="text-lg font-bold tabular-nums" dir="ltr">
            {formatMoney(dict, order.total_price)} {o.currency}
          </span>
        </div>
        <div className="text-muted-foreground text-xs">
          {o.paymentMethod}: {paymentLabel(order.payment_method)}
        </div>
      </div>

      {order.delivery && (order.pickup_address || order.delivery_address) ? (
        <div className="grid gap-2 rounded-xl border p-3 text-sm">
          {order.pickup_address ? (
            <div className="flex items-start gap-2">
              <Truck className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <div className="min-w-0">
                <p className="font-medium">{o.pickupLocation}</p>
                <p className="text-muted-foreground break-words">
                  {order.pickup_address}
                </p>
                {(() => {
                  const url = mapsUrl(order.pickup_lat, order.pickup_lng);
                  return url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
                    >
                      <MapPin className="size-3" />
                      {o.viewOnMap}
                      <ExternalLink className="size-3" />
                    </a>
                  ) : null;
                })()}
              </div>
            </div>
          ) : null}

          {order.delivery_address ? (
            <div className="flex items-start gap-2">
              <MapPin className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <div className="min-w-0">
                <p className="font-medium">{o.deliveryInfo}</p>
                <p className="text-muted-foreground break-words">
                  {order.delivery_address}
                </p>
                {(() => {
                  const url = mapsUrl(order.delivery_lat, order.delivery_lng);
                  return url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
                    >
                      <MapPin className="size-3" />
                      {o.viewOnMap}
                      <ExternalLink className="size-3" />
                    </a>
                  ) : null;
                })()}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {order.completed_at ? (
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <CheckCircle2 className="text-success size-3.5" />
          {o.completedAt}: {formatDateTime(dict, order.completed_at)}
        </p>
      ) : null}

      {!orderIsFinished(order.status) ? (
        <DialogFooter className="flex-row justify-end gap-2">
          <Button
            variant="success"
            disabled={finishing}
            onClick={onMarkFinished}
          >
            {finishing ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
            {o.markFinished}
          </Button>
        </DialogFooter>
      ) : (
        <DialogFooter className="flex-row justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline">{o.cancel}</Button>
          </DialogClose>
        </DialogFooter>
      )}
    </>
  );
}