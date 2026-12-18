"use client";

import { useState, useMemo } from "react";
import {
  Plus,
  Minus,
  Trash2,
  X,
  Check,
  CheckCircle,
  Truck,
  CreditCard,
  Loader2,
  ReceiptText,
  MessageCircle,
  Search,
  Smartphone,
  CalendarClock,
  UserRound,
  Sparkles,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatMoney, formatCustomerNumber } from "@/lib/format";
import { cn } from "cn";
import type { Dict } from "@/lib/i18n/dictionaries";
import { normalizeSearchText } from "@/lib/search";
import { useStoredString, writeStoredString } from "@/lib/use-local-storage";

import {
  createOrderAction,
  getOrderNotificationAction,
  updateOrderAction,
} from "@/actions/orders";
import { lookupCustomerAction } from "@/actions/customers";
import {
  buildSmsUrl,
  buildWhatsAppUrl,
  generateOrderMessage,
  normalizeMoroccanPhone,
  readNotifyPref,
  saveNotifyPref,
  type NotifyMethod,
} from "@/lib/order-notification";

// Phone validation helper
function isValidPhone(phone: string): boolean {
  // Only numbers, at least 10 digits
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10;
}

/** ISO timestamp -> value for <input type="datetime-local"> (local time). */
function toDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type Service = {
  id: string;
  name: string;
  price: number;
  has_serial: boolean;
  serial_number: string | null;
  category_id: string | null;
  image_url: string | null;
};

type ServiceCategory = {
  id: string;
  name: string;
  sort_order: number;
};

/** User-facing key for services without a category (never a DB id). */
const UNCATEGORIZED = "none";
const RECENT_LIMIT = 6;

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  customer_number: number | null;
};

type OrderItem = {
  id?: string;
  service_id: string;
  service_name: string;
  unit_price: number;
  quantity: number;
  serial_number?: number | null;
  basket_numbers: string[] | null;
};

type ExistingOrder = {
  id: string;
  order_number: number;
  customer_id: string | null;
  status: string;
  paid: boolean;
  payment_method: string | null;
  delivery: boolean;
  delivery_price: number;
  delivery_address: string | null;
  pickup_at: string | null;
  subtotal: number;
  total_price: number;
  order_items: OrderItem[];
} | null;

export function AddOrderForm({
  dict,
  branchId,
  services,
  categories,
  customers,
  existingOrder,
  employeeId,
  features = [],
}: {
  dict: Dict;
  branchId: string;
  services: Service[];
  categories: ServiceCategory[];
  customers: Customer[];
  existingOrder: ExistingOrder;
  employeeId: string;
  features?: string[];
}) {
  const router = useRouter();
  const isEditMode = !!existingOrder;
  const o = dict.orders;
  const pickupEnabled = features.includes("pickup_scheduling");

  // Form state
  const initialCustomer = useMemo(
    () =>
      existingOrder?.customer_id
        ? customers.find((c) => c.id === existingOrder.customer_id) ?? null
        : null,
    [existingOrder, customers]
  );
  const initialItems = useMemo(
    () =>
      existingOrder
        ? existingOrder.order_items.map((item) => ({
            ...item,
            basket_numbers: item.basket_numbers || [],
          }))
        : [],
    [existingOrder]
  );
  const initialCounters = useMemo(() => {
    const counters: Record<string, number> = {};
    for (const item of initialItems) {
      const current = counters[item.service_id] || 0;
      if (item.serial_number && item.serial_number > current) {
        counters[item.service_id] = item.serial_number;
      }
    }
    return counters;
  }, [initialItems]);

  const [customerName, setCustomerName] = useState(() => initialCustomer?.name ?? "");
  const [customerPhone, setCustomerPhone] = useState(() => initialCustomer?.phone ?? "");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    () => existingOrder?.customer_id ?? null
  );
  const [selectedCustomerNumber, setSelectedCustomerNumber] = useState<number | null>(
    () => initialCustomer?.customer_number ?? null
  );
  // When the attached customer is detached with the X button, remember its id
  // so saving still updates that same client. Fixing a phone typo must not
  // silently create a duplicate customer.
  const [detachedCustomerId, setDetachedCustomerId] = useState<string | null>(
    null
  );
  const [searchResults, setSearchResults] = useState<Customer[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);

  // Returning-customer lookup by Customer ID (numeric, DB-issued).
  const [customerIdInput, setCustomerIdInput] = useState(() =>
    initialCustomer?.customer_number ? String(initialCustomer.customer_number) : ""
  );
  const [customerLookup, setCustomerLookup] = useState<
    "idle" | "checking" | "found" | "notfound"
  >(() => (existingOrder?.customer_id && initialCustomer?.customer_number ? "found" : "idle"));

  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [serviceSearch, setServiceSearch] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [serialNumber, setSerialNumber] = useState<number | null>(null);
  const [basketNumbers, setBasketNumbers] = useState<string[]>([]);
  const [newBasketNumber, setNewBasketNumber] = useState("");
  const [basketError, setBasketError] = useState<string | null>(null);
  const [checkingBasket] = useState<string | null>(null);

  const [orderItems, setOrderItems] = useState<OrderItem[]>(initialItems);
  const [itemsSerialCounters, setItemsSerialCounters] =
    useState<Record<string, number>>(initialCounters);

  const [paid, setPaid] = useState(() => existingOrder?.paid ?? false);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "other">(
    () => (existingOrder?.payment_method as "cash" | "card" | "other") ?? "cash"
  );

  const [delivery, setDelivery] = useState(() => existingOrder?.delivery ?? false);
  const [deliveryPrice, setDeliveryPrice] = useState(() => existingOrder?.delivery_price ?? 0);
  const [deliveryAddress, setDeliveryAddress] = useState(
    () => existingOrder?.delivery_address ?? ""
  );
  const [pickupAt, setPickupAt] = useState(() =>
    toDateTimeInput(existingOrder?.pickup_at)
  );

  const [submitting, setSubmitting] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Post-creation customer notification (WhatsApp / SMS)
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [notifyPhone, setNotifyPhone] = useState<string | null>(null);
  const [notifyMessage, setNotifyMessage] = useState("");
  const [rememberPref, setRememberPref] = useState(false);

  // Get selected service
  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) || null,
    [services, selectedServiceId]
  );

  const recentKey = `service-recents:${branchId}`;
  const categoryKey = `service-category:${branchId}`;

  // Device-local conveniences: the last category used and the last services
  // added. `useStoredString` keeps SSR stable and avoids a mount effect.
  const activeCategory = useStoredString(categoryKey, "all");
  const storedRecent = useStoredString(recentKey, "");

  const recentServiceIds = useMemo(() => {
    if (!storedRecent) return [];
    try {
      const parsed: unknown = JSON.parse(storedRecent);
      return Array.isArray(parsed)
        ? parsed.filter((value): value is string => typeof value === "string")
        : [];
    } catch {
      return [];
    }
  }, [storedRecent]);

  const categoryNameById = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories]
  );

  const searchNeedle = normalizeSearchText(serviceSearch);

  const visibleServices = useMemo(() => {
    // Typing searches the whole catalogue; the chips only narrow the list the
    // user is browsing.
    const pool =
      !searchNeedle || activeCategory === "all"
        ? services
        : services.filter(
            (service) =>
              (service.category_id ?? UNCATEGORIZED) === activeCategory
          );

    if (!searchNeedle) return pool;
    return pool.filter((service) => {
      const category = service.category_id
        ? (categoryNameById.get(service.category_id) ?? "")
        : "";
      return (
        normalizeSearchText(service.name).includes(searchNeedle) ||
        normalizeSearchText(category).includes(searchNeedle)
      );
    });
  }, [services, activeCategory, searchNeedle, categoryNameById]);

  const serviceGroups = useMemo(() => {
    const positions = new Map(
      categories.map((category, index) => [category.id, index])
    );
    const groups = new Map<
      string,
      { key: string; name: string | null; services: Service[] }
    >();

    for (const service of visibleServices) {
      const categoryId = service.category_id;
      const known = !!categoryId && categoryNameById.has(categoryId);
      const key = known && categoryId ? categoryId : UNCATEGORIZED;
      const group = groups.get(key) ?? {
        key,
        name: known && categoryId ? (categoryNameById.get(categoryId) ?? null) : null,
        services: [],
      };
      group.services.push(service);
      groups.set(key, group);
    }

    return [...groups.values()].sort((a, b) => {
      if (a.key === UNCATEGORIZED) return 1;
      if (b.key === UNCATEGORIZED) return -1;
      return (positions.get(a.key) ?? 0) - (positions.get(b.key) ?? 0);
    });
  }, [visibleServices, categories, categoryNameById]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const service of services) {
      const categoryId = service.category_id;
      const key =
        categoryId && categoryNameById.has(categoryId)
          ? categoryId
          : UNCATEGORIZED;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [services, categoryNameById]);

  const recentServices = useMemo(
    () =>
      recentServiceIds
        .map((id) => services.find((service) => service.id === id))
        .filter((service): service is Service => !!service),
    [recentServiceIds, services]
  );

  const selectCategory = (key: string) => {
    writeStoredString(categoryKey, key);
  };

  const rememberService = (id: string) => {
    const next = [id, ...recentServiceIds.filter((value) => value !== id)].slice(
      0,
      RECENT_LIMIT
    );
    writeStoredString(recentKey, JSON.stringify(next));
  };

  // Calculate prices
  const servicesTotal = useMemo(
    () => orderItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0),
    [orderItems]
  );

  const totalPrice = useMemo(
    () => servicesTotal + (delivery ? deliveryPrice : 0),
    [servicesTotal, delivery, deliveryPrice]
  );

  // Services without a serial number require at least one basket.
  const serviceRequiresBasket = !!selectedService && !selectedService.has_serial;
  const serviceRdyToAdd =
    !!selectedService &&
    quantity >= 1 &&
    (!serviceRequiresBasket || basketNumbers.length > 0);

  // Live lookup while typing name or phone. Suggestions are for picking an
  // EXISTING customer; when nothing matches, the customer is auto-created on save.
  const handleCustomerSearch = (
    field: "name" | "phone",
    name: string,
    phone: string
  ) => {
    if (field === "name") setCustomerName(name);
    else setCustomerPhone(phone);
    // Clearing both fields is a deliberate "start over": forget the detached
    // client so the next save can create/select a different customer.
    if (!name.trim() && !phone.trim()) setDetachedCustomerId(null);
    setSelectedCustomerId(null);
    setSelectedCustomerNumber(null);
    setCustomerLookup("idle");
    setValidationErrors((prev) => ({
      ...prev,
      customer: "",
      customerName: "",
      customerPhone: "",
    }));

    const q = (field === "name" ? name : phone).trim().toLowerCase();
    if (q.length < 2) {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    const results = customers.filter((c) =>
      field === "name"
        ? c.name.toLowerCase().includes(q)
        : !!c.phone && c.phone.toLowerCase().includes(q)
    );
    setSearchResults(results.slice(0, 10));
    setShowSearchResults(true);
  };

  const applyCustomer = (customer: Customer) => {
    setSelectedCustomerId(customer.id);
    setSelectedCustomerNumber(customer.customer_number ?? null);
    setDetachedCustomerId(null);
    setCustomerName(customer.name);
    setCustomerPhone(customer.phone || "");
    setCustomerIdInput(
      customer.customer_number ? String(customer.customer_number) : ""
    );
    setSearchResults([]);
    setShowSearchResults(false);
    setCustomerLookup("found");
    setValidationErrors((prev) => ({
      ...prev,
      customer: "",
      customerName: "",
      customerPhone: "",
    }));
  };

  const selectCustomer = (customer: Customer) => {
    applyCustomer(customer);
  };

  // Look up a returning customer by its Customer ID (number).
  const handleLookupCustomer = async () => {
    const digits = customerIdInput.replace(/\D/g, "");
    const number = Number.parseInt(digits, 10);
    if (!digits || !Number.isInteger(number) || number < 1) return;

    setCustomerLookup("checking");
    const res = await lookupCustomerAction({ customer_number: number });
    setCustomerLookup("idle");
    if (!res.ok) {
      toast.error(res.error);
      setCustomerLookup("notfound");
      return;
    }
    if (!res.customer) {
      setCustomerLookup("notfound");
      return;
    }
    applyCustomer(res.customer);
  };

  // Service selection
  const handleServiceSelect = (serviceId: string) => {
    // Clicking the selected service again unchecks it and hides its details.
    if (selectedServiceId === serviceId) {
      setSelectedServiceId(null);
      setQuantity(1);
      setSerialNumber(null);
      setBasketNumbers([]);
      setNewBasketNumber("");
      setBasketError(null);
      setValidationErrors((prev) => {
        const next = { ...prev };
        delete next.service;
        delete next.quantity;
        delete next.baskets;
        return next;
      });
      return;
    }

    setSelectedServiceId(serviceId);
    const service = services.find((s) => s.id === serviceId);
    if (service) {
      setQuantity(1);
      if (service.has_serial) {
        // Use the service's serial_number from database as starting point,
        // then increment based on items already added for this service
        const serviceBaseSerial = service.serial_number ? Number(service.serial_number) : 0;
        const currentOrderSerial = itemsSerialCounters[serviceId] || 0;
        const nextSerial = Math.max(serviceBaseSerial, currentOrderSerial) + 1;
        setSerialNumber(nextSerial);
      } else {
        setSerialNumber(null);
      }
    }
    setBasketNumbers([]);
    setNewBasketNumber("");
    setBasketError(null);
  };

  // Add basket number
  const handleAddBasket = () => {
    if (!newBasketNumber.trim()) return;

    if (basketNumbers.includes(newBasketNumber.trim())) {
      setBasketError(o.basketAlreadyOccupied.replace("{number}", newBasketNumber.trim()));
      return;
    }

    // Baskets are NOT checked for occupancy while building the order — the
    // server enforces availability at submit (occupyBaskets), so employees are
    // never blocked mid-form when adding a new order.
    setBasketNumbers((prev) => [...prev, newBasketNumber.trim()]);
    setNewBasketNumber("");
    setBasketError(null);
    setValidationErrors((prev) => {
      const next = { ...prev };
      delete next.baskets;
      delete next.services;
      return next;
    });
  };

  const handleRemoveBasket = (basket: string) => {
    setBasketNumbers((prev) => prev.filter((b) => b !== basket));
  };

  // Add service to order
  const handleAddService = () => {
    if (!selectedServiceId) {
      setValidationErrors((prev) => ({ ...prev, service: o.validation.serviceRequired }));
      return;
    }
    if (!quantity || quantity < 1) {
      setValidationErrors((prev) => ({ ...prev, quantity: o.validation.quantityMin }));
      return;
    }

    const service = services.find((s) => s.id === selectedServiceId);
    if (!service) return;

    // Services without a serial number require at least one basket.
    if (!service.has_serial && basketNumbers.length === 0) {
      setValidationErrors((prev) => ({
        ...prev,
        baskets: o.validation.basketRequired,
      }));
      return;
    }

    // Use the serialNumber state that was already set in handleServiceSelect
    const serial = service.has_serial ? serialNumber : undefined;

    const newItem: OrderItem = {
      service_id: service.id,
      service_name: service.name,
      unit_price: service.price,
      quantity,
      serial_number: serial,
      basket_numbers: [...basketNumbers],
    };

    setOrderItems((prev) => [...prev, newItem]);
    rememberService(service.id);

    // Update serial counter to the value we just used
    if (serial) {
      setItemsSerialCounters((prev) => ({
        ...prev,
        [service.id]: serial,
      }));
    }

    // Reset service form
    setSelectedServiceId(null);
    setQuantity(1);
    setSerialNumber(null);
    setBasketNumbers([]);
    setNewBasketNumber("");
    setBasketError(null);
    setValidationErrors((prev) => {
      const next = { ...prev };
      delete next.service;
      delete next.quantity;
      delete next.services;
      delete next.baskets;
      return next;
    });
  };

  // Remove service from order
  const handleRemoveService = (index: number) => {
    setOrderItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Validate form
  const validateForm = () => {
    const errors: Record<string, string> = {};

    if (!selectedCustomerId) {
      if (!customerName.trim()) {
        errors.customerName = o.validation.customerRequired;
      }
      if (!customerPhone.trim()) {
        errors.customerPhone = o.validation.customerPhoneRequired;
      } else if (!isValidPhone(customerPhone.trim())) {
        errors.customerPhone = o.validation.customerPhoneInvalid;
      }
    }

    if (orderItems.length === 0) {
      errors.services = o.validation.atLeastOneService;
    }

    if (delivery) {
      if (!deliveryPrice || deliveryPrice < 0) {
        errors.deliveryPrice = o.validation.deliveryPriceRequired;
      }
      if (!deliveryAddress.trim()) {
        errors.deliveryAddress = o.validation.deliveryAddressRequired;
      }
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Submit form
  const handleSubmit = async () => {
    if (!validateForm()) return;

    setSubmitting(true);

    // Keep targeting the detached client (if any) so fixing a typo updates the
    // existing customer instead of creating a duplicate record.
    const hasCustomerDetails =
      !!customerName.trim() || !!customerPhone.trim();
    const effectiveCustomerId =
      selectedCustomerId ?? (hasCustomerDetails ? detachedCustomerId : null);

    const payload = {
      branch_id: branchId,
      customer_id: effectiveCustomerId,
      customer_number: selectedCustomerId ? selectedCustomerNumber : null,
      // Always send the edited name/phone. When a customer is attached the
      // server updates that customer record; without this, edits to an
      // existing client were silently thrown away.
      customer_name: customerName.trim() || null,
      customer_phone: customerPhone.trim() || null,
      employee_id: employeeId,
      status: "pending" as const,
      paid,
      payment_method: paymentMethod,
      delivery: delivery,
      delivery_price: delivery ? deliveryPrice : 0,
      delivery_address: delivery ? deliveryAddress : null,
      pickup_at:
        pickupEnabled && pickupAt ? new Date(pickupAt).toISOString() : null,
      items: orderItems.map((item) => ({
        service_id: item.service_id,
        service_name: item.service_name,
        unit_price: item.unit_price,
        quantity: item.quantity,
        serial_number: item.serial_number,
        basket_numbers: item.basket_numbers,
      })),
      subtotal: servicesTotal,
      total_price: totalPrice,
    };

    try {
      const action = isEditMode ? updateOrderAction : createOrderAction;
      const result = await action({
        ...payload,
        id: existingOrder?.id,
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success(
        isEditMode
          ? o.updatedSuccess
          : o.createdSuccessNumber.replace("{number}", String(result.orderNumber))
      );

      if (isEditMode || !result.orderId || !result.orderNumber) {
        router.push("/branch/orders");
        router.refresh();
        return;
      }

      await openCreationNotification(result.orderId);
    } catch {
      toast.error(o.genericError);
    } finally {
      setSubmitting(false);
    }
  };

  // Reset form
  const handleReset = () => {
    setCustomerName("");
    setCustomerPhone("");
    setSelectedCustomerId(null);
    setSelectedCustomerNumber(null);
    setDetachedCustomerId(null);
    setCustomerIdInput("");
    setCustomerLookup("idle");
    setSearchResults([]);
    setShowSearchResults(false);
    setSelectedServiceId(null);
    setServiceSearch("");
    setQuantity(1);
    setSerialNumber(null);
    setBasketNumbers([]);
    setNewBasketNumber("");
    setBasketError(null);
    setValidationErrors({});
    setOrderItems([]);
    setItemsSerialCounters({});
    setPaid(false);
    setPaymentMethod("cash");
    setDelivery(false);
    setDeliveryPrice(0);
    setDeliveryAddress("");
    setPickupAt("");
    setNotifyPhone(null);
    setNotifyMessage("");
    setNotifyOpen(false);
    setRememberPref(false);
  };

  const finishAndLeave = () => {
    router.push("/branch/orders");
    router.refresh();
  };

  const openNotifChannel = (method: NotifyMethod, phone: string, message: string) => {
    const url =
      method === "whatsapp"
        ? buildWhatsAppUrl(phone, message)
        : buildSmsUrl(phone, message);
    if (method === "whatsapp") {
      window.open(url, "_blank", "noopener,noreferrer");
    } else {
      window.location.href = url;
    }
  };

  const applyNotifyPref = (method: NotifyMethod) => {
    if (rememberPref) saveNotifyPref(employeeId, method);
  };

  const sendNotify = async (method: NotifyMethod) => {
    if (!notifyPhone || !notifyMessage) {
      finishAndLeave();
      return;
    }
    applyNotifyPref(method);
    openNotifChannel(method, notifyPhone, notifyMessage);
    toast(method === "whatsapp" ? o.notifyOpeningWhatsapp : o.notifyOpeningSms, {
      duration: 4000,
    });
    setNotifyOpen(false);
    finishAndLeave();
  };

  const openCreationNotification = async (orderId: string) => {
    // Fetch the actual saved order + customer so the message matches the DB.
    const res = await getOrderNotificationAction(orderId);
    if (!res.ok) {
      finishAndLeave();
      return;
    }

    const { order } = res;
    const message = generateOrderMessage({
      customerName: order.customer_name,
      orderNumber: order.order_number,
      totalAmount: order.total_price,
      paid: order.paid,
    });

    const phone = normalizeMoroccanPhone(order.customer_phone);
    if (!phone) {
      toast.error(o.notifyNoPhone);
      finishAndLeave();
      return;
    }

    // Employee preference: auto-open the preferred channel when set.
    const pref = readNotifyPref(employeeId);
    if (pref) {
      openNotifChannel(pref, phone, message);
      toast(pref === "whatsapp" ? o.notifyOpeningWhatsapp : o.notifyOpeningSms, {
        duration: 4000,
      });
      finishAndLeave();
      return;
    }

    // No saved preference → ask the employee how to send the message.
    setNotifyPhone(phone);
    setNotifyMessage(message);
    setNotifyOpen(true);
  };

  return (
    <div className="grid gap-6">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button
            asChild
            variant="outline"
            size="icon-lg"
            aria-label={dict.common.back}
          >
            <Link href="/branch/orders">
              <ArrowRight className="size-4" />
            </Link>
          </Button>
          <div className="min-w-0">
            <h1 className="font-heading text-xl font-bold tracking-tight sm:text-2xl">
              {isEditMode ? o.editOrder : o.newOrder}
            </h1>
            <p className="text-muted-foreground mt-0.5 text-sm">
              {isEditMode
                ? `${o.orderNumber} #${existingOrder?.order_number}`
                : o.description}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          onClick={handleReset}
          disabled={submitting}
        >
          <RotateCcw className="size-4" />
          {o.resetForm}
        </Button>
      </header>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_25rem]"
      >
        <div className="grid gap-5">
          {/* Customer + pickup */}
          <div
            className={cn(
              "grid gap-4",
              pickupEnabled && "lg:grid-cols-[minmax(0,1fr)_16rem] xl:grid-cols-[minmax(0,1fr)_18rem]"
            )}
          >
            <Card className="gap-0 overflow-hidden py-0">
              <div className="bg-primary/5 flex items-center gap-3 border-b p-4">
                <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
                  <UserRound className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-heading font-semibold">
                    {o.customerSelection}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {o.searchByNameOrPhone}
                  </p>
                </div>
                {selectedCustomerId ? (
                  <Badge variant="success" className="ms-auto shrink-0">
                    <Check className="size-3" />
                    {o.customerFound}
                  </Badge>
                ) : null}
              </div>

              <CardContent className="grid gap-4 p-4">
                {/* Customer name + phone */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="customer-name">{o.customerName}</Label>
                    <Input
                      id="customer-name"
                      value={customerName}
                      onChange={(e) =>
                        handleCustomerSearch(
                          "name",
                          e.target.value,
                          customerPhone
                        )
                      }
                      placeholder={o.customerNamePlaceholder}
                      disabled={!!selectedCustomerId}
                      autoComplete="off"
                      className="h-10"
                    />
                    {validationErrors.customerName && (
                      <p className="text-destructive text-sm">
                        {validationErrors.customerName}
                      </p>
                    )}
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="customer-phone">{o.customerPhone}</Label>
                    <Input
                      id="customer-phone"
                      value={customerPhone}
                      onChange={(e) => {
                        // Only allow digits and + sign
                        let value = e.target.value.replace(/[^\d+]/g, "");
                        // Only allow + at the start
                        if (value.indexOf("+") > 0) {
                          value = value.replace(/\+/g, "");
                        }
                        handleCustomerSearch("phone", customerName, value);
                        setCustomerPhone(value);
                        // Real-time validation
                        if (value.trim() && !isValidPhone(value.trim())) {
                          setValidationErrors((prev) => ({
                            ...prev,
                            customerPhone: o.validation.customerPhoneInvalid,
                          }));
                        } else {
                          setValidationErrors((prev) => {
                            const next = { ...prev };
                            if (
                              next.customerPhone ===
                              o.validation.customerPhoneInvalid
                            ) {
                              delete next.customerPhone;
                            }
                            return next;
                          });
                        }
                      }}
                      placeholder={o.customerPhonePlaceholder}
                      disabled={!!selectedCustomerId}
                      dir="ltr"
                      className="h-10 text-start"
                    />
                    {validationErrors.customerPhone && (
                      <p className="text-destructive text-sm">
                        {validationErrors.customerPhone}
                      </p>
                    )}
                  </div>
                </div>

                {/* Live suggestions while typing */}
                {showSearchResults && searchResults.length > 0 && (
                  <div className="shadow-card z-10 rounded-xl border bg-popover">
                    {searchResults.map((cust) => (
                      <button
                        key={cust.id}
                        type="button"
                        className="hover:bg-accent flex w-full cursor-pointer flex-col items-start gap-0.5 border-b px-3 py-2 text-start transition-colors last:border-b-0"
                        onClick={() => selectCustomer(cust)}
                      >
                        <span className="text-sm font-medium">{cust.name}</span>
                        {cust.phone && (
                          <span
                            className="text-muted-foreground text-xs"
                            dir="ltr"
                          >
                            {cust.phone}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {showSearchResults &&
                searchResults.length === 0 &&
                (customerName.trim() || customerPhone.trim()) ? (
                  <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                    <Plus className="size-3.5" />
                    {o.autoCreateHint}
                  </p>
                ) : null}

                {/* Selected customer */}
                {selectedCustomerId && (
                  <div className="animate-scale-in border-success/30 bg-success/5 flex items-center justify-between gap-3 rounded-xl border p-3">
                    <div className="flex items-center gap-3">
                      <span className="bg-success/15 text-success grid size-9 place-items-center rounded-full text-sm font-bold">
                        {(customerName.trim()[0] || "؟").toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5 font-medium">
                          {customerName}
                          {selectedCustomerNumber != null ? (
                            <span
                              dir="ltr"
                              className="text-muted-foreground font-mono text-xs tabular-nums"
                            >
                              #{formatCustomerNumber(selectedCustomerNumber)}
                            </span>
                          ) : null}
                        </p>
                        {customerPhone && (
                          <p
                            className="text-muted-foreground text-sm"
                            dir="ltr"
                          >
                            {customerPhone}
                          </p>
                        )}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={o.customer}
                      onClick={() => {
                        // Detach the chip but keep the values in the inputs and
                        // keep the same client as the save target, so a single
                        // wrong letter/digit can be corrected in place.
                        setDetachedCustomerId(selectedCustomerId);
                        setSelectedCustomerId(null);
                        setSelectedCustomerNumber(null);
                        setCustomerIdInput("");
                        setCustomerLookup("idle");
                      }}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <Separator className="flex-1" />
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {o.customerId}
                  </span>
                  <Separator className="flex-1" />
                </div>

                {/* Returning customer lookup by Customer ID */}
                <div className="bg-muted/30 grid gap-2 rounded-xl border p-3">
                  <div className="flex flex-wrap gap-2">
                    <Input
                      id="customer-id"
                      value={customerIdInput}
                      onChange={(e) => {
                        const v = e.target.value
                          .replace(/\D/g, "")
                          .slice(0, 9);
                        setCustomerIdInput(v);
                        setCustomerLookup("idle");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleLookupCustomer();
                        }
                      }}
                      placeholder={o.customerIdPlaceholder}
                      autoComplete="off"
                      dir="ltr"
                      className="font-mono h-10 min-w-40 flex-1 text-start tabular-nums"
                      disabled={!!selectedCustomerId}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10"
                      onClick={handleLookupCustomer}
                      disabled={
                        !!selectedCustomerId ||
                        customerLookup === "checking" ||
                        customerIdInput.trim().length === 0
                      }
                    >
                      {customerLookup === "checking" ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <Search />
                      )}
                      {o.searchCustomer}
                    </Button>
                  </div>

                  {customerIdInput && (
                    <p className="text-muted-foreground text-xs">
                      {o.customerNumberHint.replace(
                        "{number}",
                        customerIdInput.padStart(5, "0")
                      )}
                    </p>
                  )}
                  {customerLookup === "checking" && (
                    <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                      <Loader2 className="size-3.5 animate-spin" />
                      {o.customerLookupSearching}
                    </p>
                  )}
                  {customerLookup === "found" && selectedCustomerId && (
                    <p className="text-success flex items-center gap-1.5 text-xs font-medium">
                      <CheckCircle className="size-3.5" />
                      {o.customerFound}
                      {selectedCustomerNumber != null ? (
                        <span dir="ltr" className="font-mono tabular-nums">
                          #{formatCustomerNumber(selectedCustomerNumber)}
                        </span>
                      ) : null}
                    </p>
                  )}
                  {customerLookup === "notfound" && (
                    <div className="border-destructive/30 bg-destructive/5 rounded-xl border p-3 text-sm">
                      <p className="text-destructive flex items-center gap-1.5 font-medium">
                        <X className="size-3.5" />
                        {o.customerNotFound}
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs">
                        {o.customerNotFoundCreateHint}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2"
                        onClick={() => {
                          setCustomerIdInput("");
                          setCustomerLookup("idle");
                          document.getElementById("customer-name")?.focus();
                        }}
                      >
                        <Plus className="size-3.5" />
                        {o.customerCreateNew}
                      </Button>
                    </div>
                  )}
                </div>

                {validationErrors.customer && (
                  <p className="text-destructive text-sm">
                    {validationErrors.customer}
                  </p>
                )}
              </CardContent>
            </Card>

            {pickupEnabled ? (
              <Card className="gap-0 overflow-hidden py-0">
                <div className="bg-primary/5 flex items-center gap-3 border-b p-4">
                  <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
                    <CalendarClock className="size-5" />
                  </span>
                  <p className="font-heading font-semibold">{o.pickupAt}</p>
                </div>
                <CardContent className="grid gap-2 p-4">
                  <Input
                    type="datetime-local"
                    value={pickupAt}
                    onChange={(e) => setPickupAt(e.target.value)}
                    className="h-10"
                  />
                  <p className="text-muted-foreground text-xs">
                    {o.pickupAtHint}
                  </p>
                </CardContent>
              </Card>
            ) : null}
          </div>

          {/* Services */}
          <Card className="gap-0 overflow-hidden py-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
              <div className="flex items-center gap-3">
                <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
                  <Sparkles className="size-5" />
                </span>
                <div>
                  <p className="font-heading font-semibold">{o.services}</p>
                  <p className="text-muted-foreground text-xs">
                    {o.selectServiceHint}
                  </p>
                </div>
              </div>
              {orderItems.length > 0 ? (
                <Badge variant="secondary">
                  {o.itemCount.replace("{count}", String(orderItems.length))}
                </Badge>
              ) : null}
            </div>

            <CardContent className="grid gap-4 p-4">
              <div className="relative">
                <Search className="text-muted-foreground absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                <Input
                  value={serviceSearch}
                  onChange={(e) => {
                    setServiceSearch(e.target.value);
                    // Typing searches everything; dropping the chip keeps the
                    // result list and the highlighted filter in agreement.
                    if (e.target.value.trim() && activeCategory !== "all") {
                      selectCategory("all");
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && visibleServices.length > 0) {
                      e.preventDefault();
                      handleServiceSelect(visibleServices[0].id);
                    }
                  }}
                  placeholder={o.serviceSearchPlaceholder}
                  className="bg-background h-10 ps-9"
                />
              </div>

              {categories.some(
                (category) => (categoryCounts.get(category.id) ?? 0) > 0
              ) || (categoryCounts.get(UNCATEGORIZED) ?? 0) > 0 ? (
                <div
                  className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
                  role="group"
                  aria-label={o.filterByCategory}
                >
                  <Button
                    type="button"
                    size="sm"
                    variant={activeCategory === "all" ? "default" : "outline"}
                    className="shrink-0 rounded-full"
                    aria-pressed={activeCategory === "all"}
                    onClick={() => selectCategory("all")}
                  >
                    {o.allServices}
                    <span className="tabular-nums opacity-70">
                      {services.length}
                    </span>
                  </Button>
                  {categories
                    .filter(
                      (category) => (categoryCounts.get(category.id) ?? 0) > 0
                    )
                    .map((category) => (
                      <Button
                        key={category.id}
                        type="button"
                        size="sm"
                        variant={
                          activeCategory === category.id
                            ? "default"
                            : "outline"
                        }
                        className="shrink-0 rounded-full"
                        aria-pressed={activeCategory === category.id}
                        onClick={() => selectCategory(category.id)}
                      >
                        {category.name}
                        <span className="tabular-nums opacity-70">
                          {categoryCounts.get(category.id) ?? 0}
                        </span>
                      </Button>
                    ))}
                  {(categoryCounts.get(UNCATEGORIZED) ?? 0) > 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        activeCategory === UNCATEGORIZED ? "default" : "outline"
                      }
                      className="shrink-0 rounded-full"
                      aria-pressed={activeCategory === UNCATEGORIZED}
                      onClick={() => selectCategory(UNCATEGORIZED)}
                    >
                      {o.uncategorized}
                      <span className="tabular-nums opacity-70">
                        {categoryCounts.get(UNCATEGORIZED) ?? 0}
                      </span>
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {recentServices.length > 0 &&
              !searchNeedle &&
              activeCategory === "all" ? (
                <div className="grid gap-2">
                  <p className="text-muted-foreground text-xs font-medium">
                    {o.recentServices}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {recentServices.map((service) => (
                      <Button
                        key={service.id}
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="rounded-full"
                        onClick={() => handleServiceSelect(service.id)}
                      >
                        {service.name}
                        <span className="tabular-nums">
                          {formatMoney(dict, service.price)}
                        </span>
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}

              {services.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {o.noServicesAvailable}
                </p>
              ) : visibleServices.length === 0 ? (
                <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
                  <Search className="size-4" />
                  {o.noServiceMatch}
                </p>
              ) : (
                <div className="grid gap-4">
                  {serviceGroups.map((group) => (
                    <div key={group.key} className="grid gap-2">
                      {serviceGroups.length > 1 || group.name ? (
                        <p className="text-muted-foreground text-xs font-semibold">
                          {group.name ?? o.uncategorized}
                        </p>
                      ) : null}
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {group.services.map((service) => {
                          const isSelected = selectedServiceId === service.id;
                          return (
                            <button
                              key={service.id}
                              type="button"
                              onClick={() => handleServiceSelect(service.id)}
                              aria-pressed={isSelected}
                              className={cn(
                                "group relative flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-start transition-all",
                                isSelected
                                  ? "border-primary bg-primary/5 shadow-sm ring-2 ring-primary/15"
                                  : "bg-background hover:border-primary/30 hover:bg-accent/40"
                              )}
                            >
                              <span
                                className={cn(
                                  "grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg transition-colors",
                                  isSelected
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-primary/10 text-primary"
                                )}
                              >
                                {service.image_url ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={service.image_url}
                                    alt=""
                                    loading="lazy"
                                    className="size-full object-cover"
                                  />
                                ) : (
                                  <Sparkles className="size-5" />
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="line-clamp-2 block text-sm font-semibold leading-snug">
                                  {service.name}
                                </span>
                                <span className="text-primary mt-0.5 block text-sm font-bold tabular-nums">
                                  {formatMoney(dict, service.price)}
                                </span>
                                <span className="text-muted-foreground block text-[11px]">
                                  {service.has_serial
                                    ? o.serialNumber
                                    : o.basketRequiredHint}
                                </span>
                              </span>
                              {isSelected ? (
                                <span className="bg-primary text-primary-foreground grid size-5 shrink-0 place-items-center rounded-full">
                                  <Check className="size-3 group-hover:hidden" />
                                  <X className="hidden size-3 group-hover:block" />
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selectedService ? (
                <div className="bg-muted/30 grid gap-4 rounded-xl border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-muted-foreground text-xs">
                        {o.serviceSelected}
                      </p>
                      <p className="font-heading font-semibold">
                        {selectedService.name}
                      </p>
                    </div>
                    <Badge variant="secondary">
                      {formatMoney(dict, selectedService.price)}
                    </Badge>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label>{o.quantity}</Label>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-10 w-10 shrink-0"
                          aria-label={o.quantity}
                          disabled={quantity <= 1}
                          onClick={() =>
                            setQuantity((value) => Math.max(1, value - 1))
                          }
                        >
                          <Minus className="size-4" />
                        </Button>
                        <Input
                          type="number"
                          min="0.01"
                          step="any"
                          value={quantity}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            setQuantity(isNaN(val) || val <= 0 ? 1 : val);
                            setValidationErrors((prev) => ({
                              ...prev,
                              quantity: "",
                            }));
                          }}
                          placeholder={o.quantityPlaceholder}
                          className="h-10 text-center tabular-nums"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-10 w-10 shrink-0"
                          aria-label={o.quantity}
                          onClick={() =>
                            setQuantity((value) => value + 1)
                          }
                        >
                          <Plus className="size-4" />
                        </Button>
                      </div>
                      {validationErrors.quantity && (
                        <p className="text-destructive text-sm">
                          {validationErrors.quantity}
                        </p>
                      )}
                    </div>

                    {selectedService.has_serial ? (
                      <div className="grid gap-1.5">
                        <Label>{o.serialNumber}</Label>
                        <Input
                          type="number"
                          min="1"
                          value={serialNumber || ""}
                          onChange={(e) =>
                            setSerialNumber(parseInt(e.target.value) || null)
                          }
                          readOnly
                          className="h-10"
                        />
                      </div>
                    ) : null}

                    <div
                      className={cn(
                        "grid gap-1.5",
                        selectedService.has_serial && "sm:col-span-2"
                      )}
                    >
                      <Label>{o.baskets}</Label>
                      <div className="flex flex-wrap items-center gap-2">
                        {basketNumbers.map((basket, idx) => (
                          <Badge key={idx} variant="secondary" className="gap-1">
                            {basket}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={o.removeBasket}
                              className="h-5 w-5 p-0"
                              onClick={() => handleRemoveBasket(basket)}
                            >
                              <X className="size-3" />
                            </Button>
                          </Badge>
                        ))}
                        <div className="flex items-end gap-2">
                          <Input
                            value={newBasketNumber}
                            onChange={(e) => {
                              setNewBasketNumber(e.target.value);
                              setBasketError(null);
                              setValidationErrors((prev) => {
                                const next = { ...prev };
                                delete next.baskets;
                                return next;
                              });
                            }}
                            placeholder={o.basketNumberPlaceholder}
                            className="h-10 w-32"
                            disabled={checkingBasket === newBasketNumber}
                          />
                          <Button
                            type="button"
                            size="icon"
                            aria-label={o.addBasket}
                            className="h-10 w-10 shrink-0"
                            onClick={handleAddBasket}
                            disabled={
                              !newBasketNumber.trim() ||
                              checkingBasket === newBasketNumber
                            }
                          >
                            {checkingBasket === newBasketNumber ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <Plus className="size-4" />
                            )}
                          </Button>
                        </div>
                      </div>
                      {basketError && (
                        <p className="text-destructive text-sm">{basketError}</p>
                      )}
                      {validationErrors.baskets && (
                        <p className="text-destructive text-sm">
                          {validationErrors.baskets}
                        </p>
                      )}
                      {serviceRequiresBasket &&
                      basketNumbers.length === 0 &&
                      !validationErrors.baskets ? (
                        <p className="text-muted-foreground text-xs">
                          {o.basketRequiredHint}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <Button
                    type="button"
                    onClick={handleAddService}
                    disabled={!serviceRdyToAdd}
                    className="h-10 w-full sm:w-auto"
                  >
                    <Plus className="size-4" />
                    {o.addService}
                  </Button>
                  {validationErrors.service && (
                    <p className="text-destructive text-sm">
                      {validationErrors.service}
                    </p>
                  )}
                </div>
              ) : null}

              {validationErrors.services ? (
                <p className="animate-fade-in-up border-destructive/30 bg-destructive/5 text-destructive flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm">
                  <ReceiptText className="size-4 shrink-0" />
                  {validationErrors.services}
                </p>
              ) : null}
            </CardContent>
          </Card>

          {/* Payment & Delivery */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="gap-0 overflow-hidden py-0">
              <div className="flex items-center gap-3 border-b p-4">
                <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
                  <CreditCard className="size-5" />
                </span>
                <p className="font-heading font-semibold">{o.payment}</p>
                <Badge
                  variant={paid ? "success" : "secondary"}
                  className="ms-auto"
                >
                  {paid ? o.paid : o.unpaid}
                </Badge>
              </div>
              <CardContent className="grid gap-4 p-4">
                <div className="flex items-center justify-between gap-3">
                  <Label>{o.isPaid}</Label>
                  <Switch checked={paid} onCheckedChange={setPaid} />
                </div>
              </CardContent>
            </Card>

            <Card className="gap-0 overflow-hidden py-0">
              <div className="flex items-center gap-3 border-b p-4">
                <span className="bg-info/10 text-info grid size-10 shrink-0 place-items-center rounded-xl">
                  <Truck className="size-5" />
                </span>
                <p className="font-heading font-semibold">{o.delivery}</p>
                <Badge
                  variant={delivery ? "info" : "secondary"}
                  className="ms-auto"
                >
                  {delivery ? o.delivery : o.noPickup}
                </Badge>
              </div>
              <CardContent className="grid gap-4 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <Label>{o.enableDelivery}</Label>
                    <p className="text-muted-foreground text-xs">
                      {o.deliverySwitchHint}
                    </p>
                  </div>
                  <Switch checked={delivery} onCheckedChange={setDelivery} />
                </div>

                {delivery ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label>{o.deliveryPrice}</Label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={deliveryPrice}
                        onChange={(e) => {
                          setDeliveryPrice(parseFloat(e.target.value) || 0);
                          setValidationErrors((prev) => ({
                            ...prev,
                            deliveryPrice: "",
                          }));
                        }}
                        placeholder={o.deliveryPricePlaceholder}
                        className="h-10"
                      />
                      {validationErrors.deliveryPrice && (
                        <p className="text-destructive text-sm">
                          {validationErrors.deliveryPrice}
                        </p>
                      )}
                    </div>
                    <div className="grid gap-1.5 sm:col-span-2">
                      <Label>{o.deliveryAddress}</Label>
                      <Textarea
                        value={deliveryAddress}
                        onChange={(e) => {
                          setDeliveryAddress(e.target.value);
                          setValidationErrors((prev) => ({
                            ...prev,
                            deliveryAddress: "",
                          }));
                        }}
                        placeholder={o.deliveryAddressPlaceholder}
                        rows={3}
                      />
                      {validationErrors.deliveryAddress && (
                        <p className="text-destructive text-sm">
                          {validationErrors.deliveryAddress}
                        </p>
                      )}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Order summary */}
        <aside className="lg:sticky lg:top-6">
          <Card className="gap-0 overflow-hidden py-0">
            <div className="bg-secondary text-secondary-foreground flex items-center gap-2.5 p-4">
              <span className="grid size-9 place-items-center rounded-xl bg-white/10">
                <ReceiptText className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="font-heading font-semibold">{o.orderSummary}</p>
                <p className="text-xs text-white/70">{o.summaryHint}</p>
              </div>
              <Badge
                variant="secondary"
                className="ms-auto shrink-0 bg-white/10 text-white"
              >
                {o.itemCount.replace("{count}", String(orderItems.length))}
              </Badge>
            </div>

            <CardContent className="grid gap-4 p-4">
              {orderItems.length === 0 ? (
                <div className="text-muted-foreground grid place-items-center gap-1 py-6 text-center">
                  <ReceiptText className="size-6" />
                  <p className="text-sm font-medium">{o.noItemsYet}</p>
                  <p className="max-w-48 text-xs">{o.selectServiceHint}</p>
                </div>
              ) : (
                <div className="grid gap-1">
                  {orderItems.map((item, index) => (
                    <div
                      key={index}
                      className="grid gap-1.5 border-b py-2.5 last:border-b-0"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {item.service_name}
                          </p>
                          <p
                            className="text-muted-foreground text-xs tabular-nums"
                            dir="ltr"
                          >
                            ×{item.quantity} ·{" "}
                            {formatMoney(dict, item.unit_price)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="text-sm font-bold tabular-nums">
                            {formatMoney(
                              dict,
                              item.unit_price * item.quantity
                            )}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="text-destructive hover:text-destructive"
                            aria-label={o.delete}
                            onClick={() => handleRemoveService(index)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                      {item.serial_number || (item.basket_numbers?.length || 0) > 0 ? (
                        <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-[11px]">
                          {item.serial_number ? (
                            <span dir="ltr">
                              {o.orderTable.serial}: {item.serial_number}
                            </span>
                          ) : null}
                          {(item.basket_numbers || []).map((b, i) => (
                            <Badge
                              key={i}
                              variant="outline"
                              className="h-4 text-[10px]"
                            >
                              {b}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">
                    {o.servicesTotal}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(dict, servicesTotal)}
                  </span>
                </div>
                {delivery && deliveryPrice > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      {o.deliveryPriceLabel}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatMoney(dict, deliveryPrice)}
                    </span>
                  </div>
                )}
                <Separator />
                <div className="bg-primary/5 flex items-baseline justify-between gap-2 rounded-lg px-2.5 py-2">
                  <span className="text-sm font-semibold">{o.totalAmount}</span>
                  <span className="text-primary text-xl font-bold tabular-nums">
                    {formatMoney(dict, totalPrice)}
                  </span>
                </div>
              </div>

              {validationErrors.services ? (
                <p className="border-destructive/30 bg-destructive/5 text-destructive flex items-center gap-2 rounded-xl border px-3 py-2 text-xs">
                  <ReceiptText className="size-3.5 shrink-0" />
                  {validationErrors.services}
                </p>
              ) : null}

              <div className="grid gap-2">
                <Button
                  type="submit"
                  size="lg"
                  className="h-11 w-full"
                  disabled={submitting}
                >
                  {submitting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CheckCircle className="size-4" />
                  )}
                  {isEditMode ? o.updateOrder : o.createOrder}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 w-full"
                  onClick={handleReset}
                  disabled={submitting}
                >
                  <RotateCcw className="size-4" />
                  {o.resetForm}
                </Button>
              </div>
            </CardContent>
          </Card>
        </aside>
      </form>

      <Dialog open={notifyOpen} onOpenChange={(open) => !open && finishAndLeave()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageCircle className="size-5 text-primary" />
              {o.notifyTitle}
            </DialogTitle>
            <DialogDescription>{o.notifyDescription}</DialogDescription>
          </DialogHeader>

          {notifyPhone && (
            <div className="grid gap-3">
              <div className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2.5">
                <span className="text-muted-foreground text-xs">
                  {o.notifyPhoneLabel}
                </span>
                <span dir="ltr" className="text-sm font-medium">
                  {notifyPhone}
                </span>
              </div>
              <div className="rounded-xl bg-muted/40 p-3">
                <p className="text-muted-foreground mb-1.5 text-xs">
                  {o.notifyMessagePreview}
                </p>
                <pre
                  dir="ltr"
                  className="whitespace-pre-wrap rounded-lg bg-background/60 p-3 font-sans text-xs leading-relaxed"
                >
                  {notifyMessage}
                </pre>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={rememberPref}
                  onCheckedChange={(v) => setRememberPref(v === true)}
                />
                {o.notifyRemember}
              </label>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="lg"
              className="flex-1 py-2"
              onClick={() => sendNotify("whatsapp")}
            >
              <MessageCircle className="size-5 text-[#25D366]" />
              WhatsApp
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="flex-1 py-2"
              onClick={() => sendNotify("sms")}
            >
              <Smartphone className="size-5 text-primary" />
              SMS
            </Button>
            <Button variant="ghost" onClick={finishAndLeave} className="col-span-2">
              {o.notifyLater}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}