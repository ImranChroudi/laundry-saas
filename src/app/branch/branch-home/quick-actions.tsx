import {
  ArrowUpRight,
  Package,
  PlusCircle,
  ShoppingBag,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { cn } from "cn";
import type { Dict } from "@/lib/i18n/dictionaries";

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

/**
 * Static shortcuts. Kept as a server component: it has no state, so it can be
 * rendered on the server and passed into the client view as a slot.
 */
export function QuickActions({
  dict,
  features,
}: {
  dict: Dict;
  features: string[];
}) {
  const d = dict.branchHome;
  const productsEnabled = features.includes("products");
  const customersEnabled = features.includes("customers");

  return (
    <section className="grid gap-3">
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-heading text-lg font-semibold">{d.quickActions}</h2>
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
  );
}
