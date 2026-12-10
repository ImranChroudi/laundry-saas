"use client";

import { MessageCircle, Phone, Smartphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { buildSmsUrl, buildWhatsAppUrl } from "@/lib/order-notification";
import type { Dict } from "@/lib/i18n/dictionaries";
import { cn } from "@/lib/utils";

import { regularizePhone } from "./order-utils";

/**
 * Call / WhatsApp / SMS actions for an order's customer phone.
 *
 * Used by the order card and the details dialog. When `onSms` is given the SMS
 * button opens a confirm dialog; otherwise it links straight to the phone's
 * SMS app. URLs are always built with the shared helpers.
 */
export function ContactActions({
  dict,
  phone,
  message,
  onSms,
  appearance = "outline",
  className,
}: {
  dict: Dict;
  phone: string | null | undefined;
  message: string;
  onSms?: () => void;
  appearance?: "outline" | "colored";
  className?: string;
}) {
  if (!phone) return null;

  const o = dict.orders;
  const colored = appearance === "colored";
  const coloredClass = colored
    ? {
        call: "h-10 border-transparent bg-blue-600 text-white shadow-sm shadow-blue-600/25 hover:bg-blue-700 hover:text-white sm:h-9",
        whatsapp:
          "h-10 border-transparent bg-[#25D366] text-white shadow-sm shadow-emerald-600/25 hover:bg-[#1DB954] hover:text-white sm:h-9",
        sms: "h-10 border-transparent bg-violet-600 text-white shadow-sm shadow-violet-600/25 hover:bg-violet-700 hover:text-white sm:h-9",
      }
    : { call: undefined, whatsapp: undefined, sms: undefined };

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <Button
        variant="outline"
        size="sm"
        className={coloredClass.call}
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
        className={coloredClass.whatsapp}
        asChild
      >
        <a
          href={buildWhatsAppUrl(regularizePhone(phone), message)}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle />
          {o.whatsapp}
        </a>
      </Button>
      {onSms ? (
        <Button
          variant="outline"
          size="sm"
          className={coloredClass.sms}
          onClick={onSms}
        >
          <Smartphone />
          {o.sendSms}
        </Button>
      ) : (
        <Button
          variant="outline"
          size="sm"
          className={coloredClass.sms}
          asChild
        >
          <a href={buildSmsUrl(regularizePhone(phone), message)}>
            <Smartphone />
            {o.sendSms}
          </a>
        </Button>
      )}
    </div>
  );
}
