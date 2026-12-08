"use client";

import { Menu } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Fired by the header button; the admin nav listens and opens its sheet. */
export const ADMIN_MENU_EVENT = "admin:open-mobile-menu";

export function AdminMobileMenuButton({ label }: { label: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      className="lg:hidden"
      aria-label={label}
      title={label}
      onClick={() => window.dispatchEvent(new Event(ADMIN_MENU_EVENT))}
    >
      <Menu className="size-4" />
    </Button>
  );
}
