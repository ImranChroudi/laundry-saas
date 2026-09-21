"use client";

import { useState, useCallback, useMemo } from "react";
import {
  Search,
  Plus,
  Trash2,
  X,
  CheckCircle,
  Truck,
  CreditCard,
  Loader2,
  ReceiptText,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { formatMoney } from "@/lib/format";
import { cn } from "cn";
import type { Dict } from "@/lib/i18n/dictionaries";

import { createOrderAction, updateOrderAction } from "@/actions/orders";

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
}: {
  dict: Dict;
  branchId: string;
  services: Service[];
  customers: Customer[];
  existingOrder: ExistingOrder;
  employeeId: string;
}) {
  const router = useRouter();
  const isEditMode = !!existingOrder;
  const o = dict.orders;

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

  const [customerId, setCustomerId] = useState(() => initialCustomer?.id ?? "");
  const [customerName, setCustomerName] = useState(() => initialCustomer?.name ?? "");
  const [customerPhone, setCustomerPhone] = useState(() => initialCustomer?.phone ?? "");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    () => existingOrder?.customer_id ?? null
  );
  const [searchResults, setSearchResults] = useState<Customer[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);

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

  const [submitting, setSubmitting] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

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
    () => servicesTotal + (delivery ? deliveryPrice : 0),
    [servicesTotal, delivery, deliveryPrice]
  );

  // Get next serial number for a service
  const getNextSerial = useCallback(
    (serviceId: string) => {
      const current = itemsSerialCounters[serviceId] || 0;
      return current + 1;
    },
    [itemsSerialCounters]
  );

  // Customer search by ID
  const handleCustomerIdSearch = async () => {
    if (!customerId.trim()) return;
    setSearching(true);
    setValidationErrors((prev) => ({ ...prev, customerId: "" }));

    const cust = customers.find((c) => c.id === customerId.trim());
    if (cust) {
      setSelectedCustomerId(cust.id);
      setCustomerName(cust.name);
      setCustomerPhone(cust.phone || "");
      setSearchResults([]);
      setShowSearchResults(false);
    } else {
      setValidationErrors((prev) => ({
        ...prev,
        customerId: o.noCustomersFound,
      }));
    }
    setSearching(false);
  };

  // Customer search by name/phone
  const handleNamePhoneSearch = async (query: string) => {
    setSearchQuery(query);
    if (!query.trim() || query.length < 2) {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    setSearching(true);
    const results = customers.filter(
      (c) =>
        c.name.toLowerCase().includes(query.toLowerCase()) ||
        c.phone?.toLowerCase().includes(query.toLowerCase())
    );
    setSearchResults(results.slice(0, 10));
    setShowSearchResults(true);
    setSearching(false);
  };

  const selectCustomer = (customer: Customer) => {
    setSelectedCustomerId(customer.id);
    setCustomerId(customer.id);
    setCustomerName(customer.name);
    setCustomerPhone(customer.phone || "");
    setSearchResults([]);
    setShowSearchResults(false);
    setSearchQuery("");
    setValidationErrors((prev) => ({ ...prev, customerId: "", customerName: "", customerPhone: "" }));
  };

  // Service selection
  const handleServiceSelect = (serviceId: string) => {
    setSelectedServiceId(serviceId);
    const service = services.find((s) => s.id === serviceId);
    if (service) {
      setQuantity(1);
      if (service.has_serial) {
        setSerialNumber(getNextSerial(serviceId));
      } else {
        setSerialNumber(null);
      }
    }
    setBasketNumbers([]);
    setNewBasketNumber("");
    setBasketError(null);
  };

  // Add basket number
  const handleAddBasket = async () => {
    if (!newBasketNumber.trim()) return;

    if (basketNumbers.includes(newBasketNumber.trim())) {
      setBasketError(o.basketAlreadyOccupied.replace("{number}", newBasketNumber.trim()));
      return;
    }

    // Check if basket is occupied (excluding current order items being edited)
    setCheckingBasket(newBasketNumber.trim());
    const response = await fetch("/api/branch/orders/check-basket", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId,
        basketNumber: newBasketNumber.trim(),
        excludeOrderId: existingOrder?.id,
      }),
    });
    const data = await response.json();
    setCheckingBasket(null);

    if (!data.available) {
      setBasketError(o.basketAlreadyOccupied.replace("{number}", newBasketNumber.trim()));
      return;
    }

    setBasketNumbers((prev) => [...prev, newBasketNumber.trim()]);
    setNewBasketNumber("");
    setBasketError(null);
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

    const serial = service.has_serial ? getNextSerial(selectedServiceId) : undefined;

    const newItem: OrderItem = {
      service_id: service.id,
      service_name: service.name,
      unit_price: service.price,
      quantity,
      serial_number: serial,
      basket_numbers: [...basketNumbers],
    };

    setOrderItems((prev) => [...prev, newItem]);

    // Update serial counter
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

    if (!selectedCustomerId && (!customerName.trim() || !customerPhone.trim())) {
      errors.customer = o.validation.customerRequired;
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
      employee_id: employeeId,
      status: "pending" as const,
      paid,
      payment_method: paymentMethod,
      delivery,
      delivery_price: delivery ? deliveryPrice : 0,
      delivery_address: delivery ? deliveryAddress : null,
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

      toast.success(isEditMode ? o.updatedSuccess : o.createdSuccess);
      router.push("/branch/orders");
      router.refresh();
    } catch {
      toast.error(o.genericError);
    } finally {
      setSubmitting(false);
    }
  };

  // Reset form
  const handleReset = () => {
    setCustomerId("");
    setCustomerName("");
    setCustomerPhone("");
    setSelectedCustomerId(null);
    setSearchResults([]);
    setShowSearchResults(false);
    setSearchQuery("");
    setSelectedServiceId(null);
    setQuantity(1);
    setSerialNumber(null);
    setBasketNumbers([]);
    setNewBasketNumber("");
    setBasketError(null);
    setOrderItems([]);
    setItemsSerialCounters({});
    setPaid(false);
    setPaymentMethod("cash");
    setDelivery(false);
    setDeliveryPrice(0);
    setDeliveryAddress("");
    setValidationErrors({});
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
            {/* Search by Customer ID */}
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Label htmlFor="customer-id">{o.customerId}</Label>
                <div className="flex gap-2">
                  <Input
                    id="customer-id"
                    value={customerId}
                    onChange={(e) => {
                      setCustomerId(e.target.value);
                      setValidationErrors((prev) => ({ ...prev, customerId: "" }));
                    }}
                    placeholder={o.customerIdPlaceholder}
                    disabled={!!selectedCustomerId}
                  />
                  <Button
                    type="button"
                    onClick={handleCustomerIdSearch}
                    disabled={searching || !!selectedCustomerId || !customerId.trim()}
                  >
                    {searching ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
                  </Button>
                </div>
                {validationErrors.customerId && (
                  <p className="text-destructive text-sm">{validationErrors.customerId}</p>
                )}
              </div>
            </div>

            {/* Search by Name/Phone */}
            <div>
              <Label>{o.searchByNameOrPhone}</Label>
              <div className="relative">
                <Input
                  value={searchQuery}
                  onChange={(e) => handleNamePhoneSearch(e.target.value)}
                  placeholder={o.customerNamePlaceholder}
                  disabled={!!selectedCustomerId}
                />
                {showSearchResults && searchResults.length > 0 && (
                  <div className="shadow-card absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border bg-popover">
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
                    {searchResults.length === 0 && (
                      <div className="text-muted-foreground px-3 py-2 text-sm">
                        {o.noCustomersFound}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Selected Customer Display */}
            {selectedCustomerId && (
              <div className="animate-scale-in flex items-center justify-between gap-3 rounded-xl border border-success/30 bg-success/5 p-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-full bg-success/15 text-sm font-bold text-success">
                    {(customerName.trim()[0] || "؟").toUpperCase()}
                  </span>
                  <div>
                    <p className="font-medium">{customerName}</p>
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
                    setCustomerId("");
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
                <div className="grid grid-cols-2 gap-2 mt-2 sm:grid-cols-3 lg:grid-cols-4">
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
              )}
            </div>

            {/* Selected Service Details */}
            {selectedService && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 border-t pt-4">
                <div>
                  <Label>{o.quantity}</Label>
                  <Input
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => {
                      setQuantity(parseInt(e.target.value) || 1);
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
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <Button type="button" onClick={handleAddService} className="w-full">
                    <Plus className="size-4 mr-2" />
                    {o.addService}
                  </Button>
                  {validationErrors.service && (
                    <p className="text-destructive text-sm">{validationErrors.service}</p>
                  )}
                </div>
              </div>
            )}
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
            <CardContent>
              <ScrollArea className="max-h-64">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{o.orderTable.quantity}</TableHead>
                      <TableHead>{o.orderTable.serial}</TableHead>
                      <TableHead>{o.orderTable.baskets}</TableHead>
                      <TableHead>{o.orderTable.price}</TableHead>
                      <TableHead>{o.orderTable.service}</TableHead>
                      <TableHead>{o.orderTable.actions}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orderItems.map((item, index) => (
                      <TableRow key={index}>
                        <TableCell>{item.quantity}x</TableCell>
                        <TableCell>{item.serial_number || "-"}</TableCell>
                        <TableCell>
                          {(item.basket_numbers?.length || 0) > 0 ? (
                            <span className="flex flex-wrap gap-1">
                              {(item.basket_numbers || []).map((b, i) => (
                                <Badge key={i} variant="outline" className="text-xs">
                                  {b}
                                </Badge>
                              ))}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {formatMoney(dict, item.unit_price * item.quantity)} {o.currency}
                        </TableCell>
                        <TableCell className="font-medium">{item.service_name}</TableCell>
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
              </ScrollArea>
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
              <div>
                <Label>{o.paymentMethod}</Label>
                <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as "cash" | "card" | "other")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">{o.paymentMethodCash}</SelectItem>
                    <SelectItem value="card">{o.paymentMethodCard}</SelectItem>
                    <SelectItem value="other">{o.paymentMethodOther}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Delivery */}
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
            {delivery && deliveryPrice > 0 && (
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
    </div>
  );
}