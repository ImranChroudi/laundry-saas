import { describe, expect, it } from "vitest";

import {
  desiredStoredStatus,
  evaluateBillingState,
  periodDates,
  trialDates,
} from "@/lib/billing/state";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-06-15T12:00:00.000Z");

function iso(offsetDays: number): string {
  return new Date(NOW.getTime() + offsetDays * DAY).toISOString();
}

describe("billing state machine", () => {
  it("trial offers full access until trial_ends_at", () => {
    const before = evaluateBillingState(
      { subscription_status: "trialing", trial_ends_at: iso(1) },
      NOW
    );
    expect(before.phase).toBe("trial");
    expect(before.allowsAccess).toBe(true);
    expect(before.isGrace).toBe(false);

    const atEnd = evaluateBillingState(
      { subscription_status: "trialing", trial_ends_at: iso(0) },
      NOW
    );
    expect(atEnd.phase).toBe("trial");
    expect(atEnd.allowsAccess).toBe(true);
  });

  it("enters a 5-day grace period after the trial ends", () => {
    const grace = evaluateBillingState(
      {
        subscription_status: "trialing",
        trial_ends_at: iso(-2),
        grace_ends_at: iso(3),
      },
      NOW
    );
    expect(grace.phase).toBe("grace");
    expect(grace.allowsAccess).toBe(true);
    expect(grace.isGrace).toBe(true);
    expect(grace.daysLeftInGrace).toBe(3);
  });

  it("blocks access after the grace deadline", () => {
    const blocked = evaluateBillingState(
      {
        subscription_status: "trialing",
        trial_ends_at: iso(-6),
        grace_ends_at: iso(-1),
      },
      NOW
    );
    expect(blocked.phase).toBe("blocked");
    expect(blocked.allowsAccess).toBe(false);
    expect(blocked.isBlocked).toBe(true);
  });

  it("active paid period rolls into grace at period end and blocks after 5 days", () => {
    const active = evaluateBillingState(
      {
        subscription_status: "active",
        current_period_end: iso(10),
        grace_ends_at: iso(15),
      },
      NOW
    );
    expect(active.phase).toBe("active");

    const grace = evaluateBillingState(
      {
        subscription_status: "active",
        current_period_end: iso(-3),
        grace_ends_at: iso(2),
      },
      NOW
    );
    expect(grace.phase).toBe("grace");
    expect(grace.daysLeftInGrace).toBe(2);

    const blocked = evaluateBillingState(
      {
        subscription_status: "past_due",
        current_period_end: iso(-10),
        grace_ends_at: iso(-5),
      },
      NOW
    );
    expect(blocked.phase).toBe("blocked");
  });

  it("derives grace from due date + 5 days when no grace timestamp is stored", () => {
    const grace = evaluateBillingState(
      { subscription_status: "active", current_period_end: iso(-1) },
      NOW
    );
    expect(grace.phase).toBe("grace");
    expect(grace.graceEndsAt).toBe(new Date(NOW.getTime() + 4 * DAY).toISOString());

    const blocked = evaluateBillingState(
      { subscription_status: "active", current_period_end: iso(-6) },
      NOW
    );
    expect(blocked.phase).toBe("blocked");
  });

  it("manual/terminal statuses are always blocked", () => {
    for (const status of ["paused", "canceled", "incomplete", "incomplete_expired"]) {
      const evaluation = evaluateBillingState(
        {
          subscription_status: status,
          // Even a future paid period cannot override a manual suspension.
          current_period_end: iso(20),
          grace_ends_at: iso(25),
        },
        NOW
      );
      expect(evaluation.phase).toBe("blocked");
      expect(evaluation.allowsAccess).toBe(false);
    }
  });

  it("unpaid is blocked even with a future-looking legacy timestamp", () => {
    const evaluation = evaluateBillingState(
      { subscription_status: "unpaid", current_period_end: iso(5) },
      NOW
    );
    expect(evaluation.phase).toBe("blocked");
  });

  it("unknown statuses fail closed", () => {
    const evaluation = evaluateBillingState(
      { subscription_status: "something_new" },
      NOW
    );
    expect(evaluation.phase).toBe("blocked");
    expect(evaluation.allowsAccess).toBe(false);
  });

  it("legacy active rows without timestamps stay active", () => {
    const evaluation = evaluateBillingState(
      { subscription_status: "active", current_period_end: null },
      NOW
    );
    expect(evaluation.phase).toBe("active");
    expect(evaluation.dueAt).toBeNull();
  });

  it("produces trial and paid period boundaries", () => {
    const trial = trialDates(NOW);
    expect(trial.trialEndsAt.getTime()).toBe(NOW.getTime() + 14 * DAY);
    expect(trial.graceEndsAt.getTime()).toBe(trial.trialEndsAt.getTime() + 5 * DAY);

    const period = periodDates(NOW);
    expect(period.periodStart.toISOString()).toBe(NOW.toISOString());
    expect(period.periodEnd.toISOString()).toBe("2026-07-15T12:00:00.000Z");
    expect(period.graceEndsAt.getTime()).toBe(period.periodEnd.getTime() + 5 * DAY);
  });

  it("maps derived phases to stored statuses", () => {
    const make = (overrides: Parameters<typeof evaluateBillingState>[0]) =>
      desiredStoredStatus(evaluateBillingState(overrides, NOW));

    expect(make({ subscription_status: "trialing", trial_ends_at: iso(1) })).toBe(
      "trialing"
    );
    expect(
      make({
        subscription_status: "active",
        current_period_end: iso(5),
        grace_ends_at: iso(10),
      })
    ).toBe("active");
    expect(
      make({
        subscription_status: "active",
        current_period_end: iso(-2),
        grace_ends_at: iso(3),
      })
    ).toBe("past_due");
    expect(
      make({
        subscription_status: "past_due",
        current_period_end: iso(-8),
        grace_ends_at: iso(-3),
      })
    ).toBe("unpaid");
  });
});
