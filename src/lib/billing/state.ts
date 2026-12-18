/**
 * Subscription/billing state evaluation (pure, no server imports).
 *
 * The database stores timestamps; access is derived from them on every
 * request so a delayed cron never leaves a stale window of access.
 *
 * Lifecycle (see .opencode/agents/PAYPAL_IMPLIEMNTATION_ROLES.md):
 *   trial   -> due at trial_ends_at           -> grace for 5 days -> blocked
 *   active  -> due at current_period_end      -> grace for 5 days -> blocked
 *   blocked -> paid successfully              -> active (new period)
 *
 * D7/D8: during grace the admin and branch keep full access with banners.
 * After grace the whole organization is blocked; the admin can still reach
 * the billing page to pay, and a successful payment restores access.
 */

import { addBillingMonth } from "./currency";

export const GRACE_DAYS = 5;
export const TRIAL_DAYS = 14;
export const EXISTING_TENANT_FREE_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export const BLOCKED_STATUSES = new Set([
  "paused",
  "canceled",
  "incomplete",
  "incomplete_expired",
]);

export type BillingPhase = "trial" | "active" | "grace" | "blocked";

export type BillingOrgLike = {
  subscription_status: string | null | undefined;
  trial_ends_at?: string | null;
  current_period_start?: string | null;
  current_period_end?: string | null;
  grace_ends_at?: string | null;
  pending_plan_id?: string | null;
  pending_plan_effective_at?: string | null;
};

export type BillingEvaluation = {
  phase: BillingPhase;
  /** True when non-billing screens must be accessible. */
  allowsAccess: boolean;
  /** True during the 5-day grace period (access allowed + banners shown). */
  isGrace: boolean;
  isBlocked: boolean;
  /** Payment due date (end of paid period or end of trial). */
  dueAt: string | null;
  /** End of the 5-day grace window, when known. */
  graceEndsAt: string | null;
  /** Whole days remaining in grace (0 when grace has ended). */
  daysLeftInGrace: number | null;
};

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function trialDates(now: Date): {
  trialEndsAt: Date;
  graceEndsAt: Date;
} {
  const trialEndsAt = addDays(now, TRIAL_DAYS);
  return { trialEndsAt, graceEndsAt: addDays(trialEndsAt, GRACE_DAYS) };
}

export function periodDates(now: Date): {
  periodStart: Date;
  periodEnd: Date;
  graceEndsAt: Date;
} {
  const periodStart = now;
  const periodEnd = addBillingMonth(now);
  return { periodStart, periodEnd, graceEndsAt: addDays(periodEnd, GRACE_DAYS) };
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isoOrNull(date: Date | null): string | null {
  return date ? date.toISOString() : null;
}

/**
 * Derive the billing phase for an organization at `now`.
 *
 * Timestamps win over the stored status: an `active` row whose period ended
 * two days ago is in grace even if the cron has not flipped `past_due` yet.
 * Manual statuses (`paused`, `canceled`, `incomplete*`) are always blocked.
 */
export function evaluateBillingState(
  org: BillingOrgLike,
  now: Date = new Date()
): BillingEvaluation {
  const status = org.subscription_status ?? "";
  const blocked = (
    phase: BillingPhase,
    dueAt: Date | null,
    graceEndsAt: Date | null
  ): BillingEvaluation => ({
    phase,
    allowsAccess: phase !== "blocked",
    isGrace: phase === "grace",
    isBlocked: phase === "blocked",
    dueAt: isoOrNull(dueAt),
    graceEndsAt: isoOrNull(graceEndsAt),
    daysLeftInGrace:
      phase === "grace" && graceEndsAt
        ? Math.max(0, Math.ceil((graceEndsAt.getTime() - now.getTime()) / DAY_MS))
        : phase === "grace"
          ? 0
          : null,
  });

  if (BLOCKED_STATUSES.has(status)) {
    return blocked("blocked", parseDate(org.current_period_end), parseDate(org.grace_ends_at));
  }

  // `unpaid` is a terminal blocked state written when grace has lapsed;
  // never let a stale future timestamp re-open access.
  if (status === "unpaid") {
    return blocked(
      "blocked",
      parseDate(org.current_period_end),
      parseDate(org.grace_ends_at)
    );
  }

  // Unknown status: fail closed rather than silently granting access.
  if (
    status !== "trialing" &&
    status !== "active" &&
    status !== "past_due" &&
    status !== "unpaid"
  ) {
    return blocked("blocked", null, null);
  }

  const isTrial = status === "trialing";
  const dueAt = isTrial
    ? parseDate(org.trial_ends_at)
    : parseDate(org.current_period_end);

  // Legacy rows without timestamps: keep active/trial tenants working (the
  // migration backfills every existing tenant with a real period end), but
  // never treat a past-due/unpaid row as active.
  if (!dueAt) {
    if (status === "past_due") {
      const graceEnds = parseDate(org.grace_ends_at);
      if (graceEnds && now.getTime() <= graceEnds.getTime()) {
        return blocked("grace", null, graceEnds);
      }
      return blocked("blocked", null, graceEnds);
    }
    if (status === "unpaid") {
      return blocked("blocked", null, parseDate(org.grace_ends_at));
    }
    return blocked(isTrial ? "trial" : "active", null, null);
  }

  const graceEndsAt = parseDate(org.grace_ends_at) ?? addDays(dueAt, GRACE_DAYS);

  if (now.getTime() <= dueAt.getTime()) {
    return blocked(isTrial ? "trial" : "active", dueAt, graceEndsAt);
  }

  if (now.getTime() <= graceEndsAt.getTime()) {
    return blocked("grace", dueAt, graceEndsAt);
  }

  return blocked("blocked", dueAt, graceEndsAt);
}

/** Whether the stored status should be `past_due` for the derived phase. */
export function desiredStoredStatus(evaluation: BillingEvaluation): string | null {
  if (evaluation.phase === "grace") return "past_due";
  if (evaluation.phase === "blocked") return "unpaid";
  if (evaluation.phase === "trial") return "trialing";
  if (evaluation.phase === "active") return "active";
  return null;
}

/** Statuses that indicate a due payment is expected now. */
export function paymentDue(evaluation: BillingEvaluation): boolean {
  return evaluation.phase === "grace" || evaluation.phase === "blocked";
}
