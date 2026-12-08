/**
 * Feature catalogue.
 *
 * Every gated capability of the app has a stable key. Plans bundle keys
 * (`plans.features`) and organizations inherit them (`organization_features`
 * is reserved for super-admin overrides). Keep this list client-safe: no
 * server imports.
 *
 * When adding a feature:
 *   1. add the key here,
 *   2. add its label/description to `dict.features.catalog`,
 *   3. seed it into the relevant plans (migration or super-admin UI),
 *   4. gate the UI/server action with `requireFeature` / `enabled`.
 */

export const FEATURE_KEYS = [
  "online_store",
  "pickup_scheduling",
  "low_stock_alerts",
  "delivery",
  "products",
  "expenses",
  "reports",
  "customers",
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];

export const ALL_FEATURES: readonly FeatureKey[] = FEATURE_KEYS;

const FEATURE_KEY_SET: ReadonlySet<string> = new Set(FEATURE_KEYS);

export function isFeatureKey(value: string): value is FeatureKey {
  return FEATURE_KEY_SET.has(value);
}

/** Keep only known keys, preserving the catalogue order. */
export function normalizeFeatures(values: readonly string[]): FeatureKey[] {
  const wanted = new Set(values);
  return FEATURE_KEYS.filter((key) => wanted.has(key));
}
