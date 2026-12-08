"use client";

import {
  BarChart3,
  Boxes,
  CalendarClock,
  Package,
  Receipt,
  Sparkles,
  Store,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { FeatureKey } from "@/lib/features";

export const FEATURE_ICONS: Record<FeatureKey, LucideIcon> = {
  online_store: Store,
  pickup_scheduling: CalendarClock,
  low_stock_alerts: Boxes,
  delivery: Truck,
  products: Package,
  expenses: Receipt,
  reports: BarChart3,
  customers: Users,
};

export function FeatureIcon({
  feature,
  className,
}: {
  feature: FeatureKey;
  className?: string;
}) {
  const Icon = FEATURE_ICONS[feature] ?? Sparkles;
  return <Icon className={className} />;
}
