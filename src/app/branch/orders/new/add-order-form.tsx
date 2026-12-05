"use client";

import { useState, useCallback, useMemo } from "react";
import {
  Plus,
  Trash2,
  X,
  CheckCircle,
  Truck,
  CreditCard,
  Loader2,
  ReceiptText,
  MessageCircle,
  Search,
  Smartphone,
  CalendarClock,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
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
};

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
  customers,
  existingOrder,
  employeeId,
  features = [],
}: {
  dict: Dict;
  branchId: string;
  services: Service[];
  customers: Customer[];
  existingOrder: ExistingOrder;
  employeeId: string;
  features?: string[];
}) {
  const router = useRouter();
  const isEditMode = !!existingOrder;
  const o = dict.orders;
  const pickupEnabled = features.includes("pickup_scheduling");
  const deliveryEnabled = features.includes("delivery");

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
  const [quantity, setQuantity] = useState(1);
  const [serialNumber, setSerialNumber] = useState<number | null>(null);
  const [basketNumbers, setBasketNumbers] = useState<string[]>([]);
  const [newBasketNumber, setNewBasketNumber] = useState("");
  const [basketError, setBasketError] = useState<string | null>(null);
  const [checkingBasket, setCheckingBasket] = useState<string | null>(null);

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

  // Calculate prices
  const servicesTotal = useMemo(
    () => orderItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0),
    [orderItems]
  );

  const totalPrice = useMemo(
    () => servicesTotal + (deliveryEnabled && delivery ? deliveryPrice : 0),
    [servicesTotal, deliveryEnabled, delivery, deliveryPrice]
  );

  // Get next serial number for a service
  const getNextSerial = useCallback(
    (serviceId: string) => {
      const current = itemsSerialCounters[serviceId] || 0;
      return current + 1;
    },
    [itemsSerialCounters]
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

    const payload = {
      branch_id: branchId,
      customer_id: selectedCustomerId,
      customer_number: selectedCustomerNumber,
      customer_name: selectedCustomerId ? null : customerName.trim() || null,
      customer_phone: selectedCustomerId ? null : customerPhone.trim() || null,
      employee_id: employeeId,
      status: "pending" as const,
      paid,
      payment_method: paymentMethod,
      delivery: deliveryEnabled ? delivery : false,
      delivery_price: deliveryEnabled && delivery ? deliveryPrice : 0,
      delivery_address:
        deliveryEnabled && delivery ? deliveryAddress : null,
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
    setCustomerIdInput("");
    setCustomerLookup("idle");
    setSearchResults([]);
    setShowSearchResults(false);
    setSelectedServiceId(null);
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold">
            {isEditMode ? o.editOrder : o.newOrder}
          </h1>
          <p className="text-muted-foreground text-sm">
            {isEditMode
              ? `${o.orderNumber} #${existingOrder?.order_number}`
              : o.description}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleReset}>
            {o.resetForm}
          </Button>
          <Link href="/branch/orders">
            <Button variant="outline">{dict.common.back}</Button>
          </Link>
        </div>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }} className="grid gap-6">
        {/* Customer Selection */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
                <ReceiptText className="size-4" />
              </span>
              {o.customerSelection}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {/* Returning customer: look up by Customer ID (number) */}
            <div className="grid gap-1.5">
              <Label htmlFor="customer-id">{o.customerId}</Label>
              <div className="flex gap-2">
                <Input
                  id="customer-id"
                  value={customerIdInput}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 9);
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
                  className="font-mono text-start tabular-nums"
                  disabled={!!selectedCustomerId}
                />
                <Button
                  type="button"
                  variant="outline"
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
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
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

            <div className="flex items-center gap-3">
              <Separator className="flex-1" />
              <span className="text-muted-foreground shrink-0 text-xs">
                {o.searchByNameOrPhone}
              </span>
              <Separator className="flex-1" />
            </div>

            {/* Customer Name + Phone (auto-match existing or create new) */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="customer-name">{o.customerName}</Label>
                <Input
                  id="customer-name"
                  value={customerName}
                  onChange={(e) => handleCustomerSearch("name", e.target.value, customerPhone)}
                  placeholder={o.customerNamePlaceholder}
                  disabled={!!selectedCustomerId}
                  autoComplete="off"
                />
                {validationErrors.customerName && (
                  <p className="text-destructive text-sm">{validationErrors.customerName}</p>
                )}
              </div>
              <div>
                <Label htmlFor="customer-phone">{o.customerPhone}</Label>
                <Input
                  id="customer-phone"
                  value={customerPhone}
                  onChange={(e) => {
                    // Only allow digits and + sign
                    let value = e.target.value.replace(/[^\d+]/g, '');
                    // Only allow + at the start
                    if (value.indexOf('+') > 0) {
                      value = value.replace(/\+/g, '');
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
                        if (next.customerPhone === o.validation.customerPhoneInvalid) {
                          delete next.customerPhone;
                        }
                        return next;
                      });
                    }
                  }}
                  placeholder={o.customerPhonePlaceholder}
                  disabled={!!selectedCustomerId}
                  dir="ltr"
                  className="text-start"
                />
                {validationErrors.customerPhone && (
                  <p className="text-destructive text-sm">{validationErrors.customerPhone}</p>
                )}
              </div>
            </div>

            {/* Live suggestions while typing */}
            {showSearchResults && searchResults.length > 0 && (
              <div className="shadow-card z-10 -mt-1 rounded-xl border bg-popover">
                {searchResults.map((cust) => (
                  <button
                    key={cust.id}
                    type="button"
                    className="flex w-full cursor-pointer flex-col items-start gap-0.5 border-b px-3 py-2 text-start transition-colors last:border-b-0 hover:bg-accent"
                    onClick={() => selectCustomer(cust)}
                  >
                    <span className="text-sm font-medium">{cust.name}</span>
                    {cust.phone && (
                      <span className="text-muted-foreground text-xs" dir="ltr">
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

            {/* Selected Customer Display */}
            {selectedCustomerId && (
              <div className="animate-scale-in flex items-center justify-between gap-3 rounded-xl border border-success/30 bg-success/5 p-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-full bg-success/15 text-sm font-bold text-success">
                    {(customerName.trim()[0] || "؟").toUpperCase()}
                  </span>
                  <div>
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
                      <p className="text-muted-foreground text-sm" dir="ltr">
                        {customerPhone}
                      </p>
                    )}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelectedCustomerId(null);
                    setSelectedCustomerNumber(null);
                    setCustomerIdInput("");
                    setCustomerLookup("idle");
                    setCustomerName("");
                    setCustomerPhone("");
                  }}
                >
                  <X className="size-4" />
                </Button>
              </div>
            )}

            {validationErrors.customer && (
              <p className="text-destructive text-sm">{validationErrors.customer}</p>
            )}
          </CardContent>
        </Card>

        {/* Services */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
                <ReceiptText className="size-4" />
              </span>
              {o.services}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {/* Available Services */}
            <div>
              <Label>{o.availableServices}</Label>
              {services.length === 0 ? (
                <p className="text-muted-foreground text-sm">{o.noServicesAvailable}</p>
              ) : (
                <div className="pb-2">
                  <div className="flex flex-wrap gap-2 mt-2 " >
                    {services.map((service) => {
                    const isSelected = selectedServiceId === service.id;
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => handleServiceSelect(service.id)}
                        className={cn(
                          "group flex cursor-pointer flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-start transition-all",
                          isSelected
                            ? "shadow-sm border-primary/40 bg-primary/8 ring-1 ring-primary/30"
                            : "hover:border-primary/30 hover:bg-accent/50"
                        )}
                      >
                        <span
                          className={cn(
                            "text-sm font-semibold",
                            isSelected ? "text-primary" : ""
                          )}
                        >
                          {service.name}
                        </span>
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {formatMoney(dict, service.price)} {o.currency}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            </div>
            {selectedService && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 border-t pt-4">
                <div>
                  <Label>{o.quantity}</Label>
                  <Input
                    type="number"
                    min="0.01"
                    step="any"
                    value={quantity}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setQuantity(isNaN(val) || val <= 0 ? 1 : val);
                      setValidationErrors((prev) => ({ ...prev, quantity: "" }));
                    }}
                    placeholder={o.quantityPlaceholder}
                  />
                  {validationErrors.quantity && (
                    <p className="text-destructive text-sm">{validationErrors.quantity}</p>
                  )}
                </div>

                {selectedService.has_serial && (
                  <div>
                    <Label>{o.serialNumber}</Label>
                    <Input
                      type="number"
                      min="1"
                      value={serialNumber || ""}
                      onChange={(e) => setSerialNumber(parseInt(e.target.value) || null)}
                      readOnly
                    />
                  </div>
                )}

                <div className="sm:col-span-2 lg:col-span-2">
                  <Label>{o.baskets}</Label>
                  <div className="flex flex-wrap gap-2">
                    {basketNumbers.map((basket, idx) => (
                      <Badge key={idx} variant="secondary" className="gap-1">
                        {basket}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 p-0"
                          onClick={() => handleRemoveBasket(basket)}
                        >
                          <X className="size-3" />
                        </Button>
                      </Badge>
                    ))}
                    <div className="flex gap-2 items-end">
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
                        className="w-32"
                        disabled={checkingBasket === newBasketNumber}
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleAddBasket}
                        disabled={!newBasketNumber.trim() || checkingBasket === newBasketNumber}
                      >
                        {checkingBasket === newBasketNumber ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Plus className="size-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                  {basketError && <p className="text-destructive text-sm">{basketError}</p>}
                  {validationErrors.baskets && (
                    <p className="text-destructive text-sm">{validationErrors.baskets}</p>
                  )}
                  {serviceRequiresBasket && basketNumbers.length === 0 && !validationErrors.baskets ? (
                    <p className="text-muted-foreground text-sm">{o.basketRequiredHint}</p>
                  ) : null}
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <Button
                    type="button"
                    onClick={handleAddService}
                    disabled={!serviceRdyToAdd}
                    className="w-full"
                  >
                    <Plus className="size-4 mr-2" />
                    {o.addService}
                  </Button>
                  {validationErrors.service && (
                    <p className="text-destructive text-sm">{validationErrors.service}</p>
                  )}
                </div>
              </div>
            )}

            {validationErrors.services ? (
              <p className="animate-fade-in-up border-destructive/30 bg-destructive/5 flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm text-destructive">
                <ReceiptText className="size-4 shrink-0" />
                {validationErrors.services}
              </p>
            ) : null}
          </CardContent>
        </Card>

        {/* Order Items Table */}
        {orderItems.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-lg bg-success/10 text-success">
                  <CheckCircle className="size-4" />
                </span>
                {o.services} ({orderItems.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <div className="min-w-[700px]">
                <Table className="w-full">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-nowrap">{o.orderTable.quantity}</TableHead>
                      <TableHead className="whitespace-nowrap">{o.orderTable.serial}</TableHead>
                      <TableHead className="whitespace-nowrap">{o.orderTable.baskets}</TableHead>
                      <TableHead className="whitespace-nowrap">{o.orderTable.price}</TableHead>
                      <TableHead className="whitespace-nowrap">{o.orderTable.service}</TableHead>
                      <TableHead className="whitespace-nowrap">{o.orderTable.actions}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orderItems.map((item, index) => (
                      <TableRow key={index}>
                        <TableCell className="whitespace-nowrap">{item.quantity}x</TableCell>
                        <TableCell className="whitespace-nowrap">{item.serial_number || "-"}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {(item.basket_numbers?.length || 0) > 0 ? (
                            <span className="flex gap-1 flex-nowrap">
                              {(item.basket_numbers || []).map((b, i) => (
                                <Badge key={i} variant="outline" className="text-xs whitespace-nowrap">
                                  {b}
                                </Badge>
                              ))}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatMoney(dict, item.unit_price * item.quantity)} {o.currency}
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-medium">{item.service_name}</TableCell>
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            onClick={() => handleRemoveService(index)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Payment & Delivery */}
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Payment */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
                  <CreditCard className="size-4" />
                </span>
                {o.payment}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="flex items-center justify-between">
                <Label>{o.isPaid}</Label>
                <Switch
                  checked={paid}
                  onCheckedChange={setPaid}
                />
              </div>
              
            </CardContent>
          </Card>

          {/* Pickup */}
          {pickupEnabled ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2.5">
                  <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
                    <CalendarClock className="size-4" />
                  </span>
                  {o.pickupAt}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2">
                <Input
                  type="datetime-local"
                  value={pickupAt}
                  onChange={(e) => setPickupAt(e.target.value)}
                />
                <p className="text-muted-foreground text-xs">
                  {o.pickupAtHint}
                </p>
              </CardContent>
            </Card>
          ) : null}

          {/* Delivery */}
          {deliveryEnabled ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-lg bg-info/10 text-info">
                  <Truck className="size-4" />
                </span>
                {o.delivery}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="flex items-center justify-between">
                <Label>{o.enableDelivery}</Label>
                <Switch
                  checked={delivery}
                  onCheckedChange={setDelivery}
                />
              </div>

              {delivery && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>{o.deliveryPrice}</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={deliveryPrice}
                      onChange={(e) => {
                        setDeliveryPrice(parseFloat(e.target.value) || 0);
                        setValidationErrors((prev) => ({ ...prev, deliveryPrice: "" }));
                      }}
                      placeholder={o.deliveryPricePlaceholder}
                    />
                    {validationErrors.deliveryPrice && (
                      <p className="text-destructive text-sm">{validationErrors.deliveryPrice}</p>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <Label>{o.deliveryAddress}</Label>
                    <Textarea
                      value={deliveryAddress}
                      onChange={(e) => {
                        setDeliveryAddress(e.target.value);
                        setValidationErrors((prev) => ({ ...prev, deliveryAddress: "" }));
                      }}
                      placeholder={o.deliveryAddressPlaceholder}
                      rows={3}
                    />
                    {validationErrors.deliveryAddress && (
                      <p className="text-destructive text-sm">{validationErrors.deliveryAddress}</p>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          ) : null}
        </div>

        {/* Price Summary */}
        <Card className="border-primary/30 bg-gradient-to-br from-primary/8 to-primary/3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ReceiptText className="size-5 text-primary" />
              {o.priceSummary}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{o.servicesTotal}</span>
              <span className="font-semibold tabular-nums">
                {formatMoney(dict, servicesTotal)} {o.currency}
              </span>
            </div>
            {deliveryEnabled && delivery && deliveryPrice > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">{o.deliveryPriceLabel}</span>
                <span className="font-semibold tabular-nums">
                  {formatMoney(dict, deliveryPrice)} {o.currency}
                </span>
              </div>
            )}
            <Separator />
            <div className="flex items-baseline justify-between">
              <span className="text-base font-semibold">{o.totalAmount}</span>
              <span className="text-3xl font-bold tabular-nums text-primary">
                {formatMoney(dict, totalPrice)}{" "}
                <span className="text-sm font-medium">{o.currency}</span>
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Submit Buttons */}
        <div className="sticky bottom-4 flex gap-3 rounded-2xl border bg-card/90 p-3 shadow-card backdrop-blur">
          <Button
            type="submit"
            size="lg"
            className="flex-1"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {isEditMode ? o.updateOrder : o.createOrder}
              </>
            ) : (
              isEditMode ? o.updateOrder : o.createOrder
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={handleReset}
            disabled={submitting}
          >
            {o.resetForm}
          </Button>
        </div>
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