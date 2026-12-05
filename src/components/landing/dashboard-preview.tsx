import {
  BarChart3,
  Bell,
  CheckCircle2,
  LayoutDashboard,
  Package,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { Dict } from "@/lib/i18n/dictionaries";

/**
 * Decorative product screenshot built with markup instead of an image so it
 * stays sharp, localised and theme-aware. Screen readers skip it entirely.
 */
export function DashboardPreview({ dict }: { dict: Dict }) {
  const d = dict.landing.showcase;

  const bars = [42, 64, 50, 78, 58, 92, 70];
  const railIcons = [LayoutDashboard, ShoppingBag, Package, Users, Wallet, BarChart3];

  return (
    <div className="relative mx-auto w-full max-w-[34rem] lg:max-w-none" aria-hidden="true">
      {/* Glow behind the frame */}
      <div className="pointer-events-none absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-primary/25 via-secondary/15 to-sky-400/20 blur-2xl" />

      <div className="rounded-[2rem] border border-border/70 bg-gradient-to-br from-primary/20 via-card to-secondary/10 p-2 shadow-lifted">
        <div className="overflow-hidden rounded-[1.6rem] border border-border/60 bg-card">
          {/* Browser chrome */}
          <div className="flex items-center gap-2 border-b border-border/60 bg-muted/40 px-4 py-2.5">
            <span className="size-2.5 rounded-full bg-red-400/80" />
            <span className="size-2.5 rounded-full bg-amber-400/80" />
            <span className="size-2.5 rounded-full bg-emerald-400/80" />
            <div className="ms-2 flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-border/50 bg-background/70 px-2.5 py-1 text-[10px] text-muted-foreground">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              <span className="truncate" dir="ltr">
                app.dar-alghasil.ma
              </span>
            </div>
          </div>

          <div className="flex">
            {/* Icon rail */}
            <aside className="hidden w-14 shrink-0 flex-col items-center gap-1.5 border-e border-border/50 bg-muted/20 py-4 sm:flex">
              <div className="mb-2 grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
                <LayoutDashboard className="size-4" />
              </div>
              {railIcons.slice(1).map((Icon, index) => (
                <div
                  key={index}
                  className="text-muted-foreground grid size-8 place-items-center rounded-lg"
                >
                  <Icon className="size-4" />
                </div>
              ))}
            </aside>

            {/* Dashboard body */}
            <div className="min-w-0 flex-1 p-3.5 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-primary">
                    {d.previewTitle}
                  </p>
                  <p className="font-heading text-sm font-bold sm:text-base">
                    {dict.brand}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="success" className="gap-1">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    {dict.landing.showcase.statusReady}
                  </Badge>
                  <span className="grid size-7 place-items-center rounded-full bg-muted text-muted-foreground">
                    <Bell className="size-3.5" />
                  </span>
                </div>
              </div>

              {/* KPI cards */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: d.revenue, value: "4 850", accent: "text-emerald-600" },
                  { label: d.orders, value: "38", accent: "text-primary" },
                  { label: d.customers, value: "7", accent: "text-sky-600" },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-border/60 bg-background/70 p-2.5"
                  >
                    <p className="text-muted-foreground truncate text-[9px] font-medium">
                      {kpi.label}
                    </p>
                    <p
                      className={`font-heading mt-0.5 text-base font-extrabold ${kpi.accent}`}
                      dir="ltr"
                    >
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Chart */}
              <div className="mt-3 rounded-xl border border-border/60 bg-background/70 p-3">
                <div className="mb-2.5 flex items-center justify-between">
                  <p className="text-muted-foreground text-[9px] font-medium">
                    {d.chartLabel}
                  </p>
                  <span className="text-[9px] font-semibold text-emerald-600" dir="ltr">
                    +18%
                  </span>
                </div>
                <div className="flex h-16 items-end gap-1.5" dir="ltr">
                  {bars.map((height, index) => (
                    <div
                      key={index}
                      className={`flex-1 rounded-t-sm ${
                        index === 5 ? "bg-primary" : "bg-primary/25"
                      }`}
                      style={{ height: `${height}%` }}
                    />
                  ))}
                </div>
              </div>

              {/* Latest orders */}
              <div className="mt-3 rounded-xl border border-border/60 bg-background/70 p-3">
                <p className="text-muted-foreground mb-2 text-[9px] font-medium">
                  {d.latestOrders}
                </p>
                <div className="grid gap-1.5">
                  {[
                    { label: d.order1, status: d.statusDelivered, amount: "120" },
                    { label: d.order2, status: d.statusWash, amount: "90" },
                    { label: d.order3, status: d.statusReady, amount: "75" },
                  ].map((order) => (
                    <div
                      key={order.label}
                      className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2 py-1.5"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="grid size-5 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
                          <ShoppingBag className="size-3" />
                        </span>
                        <span className="truncate text-[10px] font-medium">
                          {order.label}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span className="text-muted-foreground text-[9px]">
                          {order.status}
                        </span>
                        <span className="text-[10px] font-bold">
                          {order.amount} {dict.landing.pricing.currency}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating cards */}
      <div className="absolute -top-4 -end-2 hidden items-center gap-2 rounded-2xl border border-border/60 bg-card/95 px-3 py-2 shadow-lifted backdrop-blur sm:flex">
        <span className="grid size-8 place-items-center rounded-xl bg-emerald-500/12 text-emerald-600">
          <CheckCircle2 className="size-4" />
        </span>
        <span className="leading-tight">
          <span className="block text-[10px] text-muted-foreground">
            {d.delivered}
          </span>
          <span className="block text-xs font-bold" dir="ltr">
            {d.deliveredAmount}
          </span>
        </span>
      </div>

      <div className="absolute -bottom-5 -start-2 hidden items-center gap-2 rounded-2xl border border-border/60 bg-card/95 px-3 py-2 shadow-lifted backdrop-blur sm:flex">
        <span className="grid size-8 place-items-center rounded-xl bg-primary/10 text-primary">
          <ShoppingBag className="size-4" />
        </span>
        <span className="leading-tight">
          <span className="block text-[10px] text-muted-foreground">
            {d.newOrder} <span dir="ltr">{d.newOrderNumber}</span>
          </span>
          <span className="block text-xs font-bold">{d.statusWash}</span>
        </span>
      </div>
    </div>
  );
}
