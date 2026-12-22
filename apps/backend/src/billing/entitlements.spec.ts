import { describe, expect, it } from "vite-plus/test";
import {
  computeEntitlement,
  mapStripeSubscriptionStatus,
  resolveEntitlement,
} from "./entitlements";

describe("computeEntitlement", () => {
  const now = new Date("2026-12-16T12:00:00.000Z");

  it("returns false/null/null when there are no grants or only ended grants", () => {
    expect(computeEntitlement([], now)).toEqual({
      plus: false,
      until: null,
      source: null,
      shared: false,
    });
    expect(
      computeEntitlement(
        [
          {
            source: "stripe",
            plan: "monthly",
            status: "ended",
            currentPeriodEnd: new Date("2027-01-16T12:00:00Z"),
          },
        ],
        now,
      ),
    ).toEqual({ plus: false, until: null, source: null, shared: false });
  });

  it("treats currentPeriodEnd exactly at now or earlier as ended, and 1ms later as active", () => {
    // Boundary: period end 1ms before now -> expired
    expect(
      computeEntitlement(
        [
          {
            source: "stripe",
            plan: "monthly",
            status: "active",
            currentPeriodEnd: new Date(now.getTime() - 1),
          },
        ],
        now,
      ),
    ).toEqual({ plus: false, until: null, source: null, shared: false });

    // Boundary: period end equal to now -> expired (must be strictly in the future)
    expect(
      computeEntitlement(
        [
          {
            source: "stripe",
            plan: "monthly",
            status: "active",
            currentPeriodEnd: new Date(now.getTime()),
          },
        ],
        now,
      ),
    ).toEqual({ plus: false, until: null, source: null, shared: false });

    // Boundary: period end 1ms after now -> active
    const future = new Date(now.getTime() + 1);
    expect(
      computeEntitlement(
        [{ source: "stripe", plan: "monthly", status: "active", currentPeriodEnd: future }],
        now,
      ),
    ).toEqual({ plus: true, until: future.toISOString(), source: "stripe", shared: false });
  });

  it("picks the active grant with the latest currentPeriodEnd", () => {
    const earlier = new Date("2027-01-01T00:00:00.000Z");
    const later = new Date("2027-06-01T00:00:00.000Z");
    expect(
      computeEntitlement(
        [
          { source: "app_store", plan: "annual", status: "active", currentPeriodEnd: earlier },
          { source: "stripe", plan: "annual", status: "active", currentPeriodEnd: later },
        ],
        now,
      ),
    ).toEqual({ plus: true, until: later.toISOString(), source: "stripe", shared: false });

    // Reverse order produces the same result
    expect(
      computeEntitlement(
        [
          { source: "stripe", plan: "annual", status: "active", currentPeriodEnd: later },
          { source: "app_store", plan: "annual", status: "active", currentPeriodEnd: earlier },
        ],
        now,
      ),
    ).toEqual({ plus: true, until: later.toISOString(), source: "stripe", shared: false });
  });

  it("gives a manual grant priority over dated subscriptions and ignores ended manual grants", () => {
    const subEnd = new Date("2027-12-31T23:59:59.000Z");
    expect(
      computeEntitlement(
        [
          { source: "app_store", plan: "annual", status: "active", currentPeriodEnd: subEnd },
          { source: "manual", plan: "manual", status: "active", currentPeriodEnd: null },
        ],
        now,
      ),
    ).toEqual({ plus: true, until: null, source: "manual", shared: false });

    // Ended manual grant falls back to active subscription
    expect(
      computeEntitlement(
        [
          { source: "manual", plan: "manual", status: "ended", currentPeriodEnd: null },
          { source: "play", plan: "monthly", status: "active", currentPeriodEnd: subEnd },
        ],
        now,
      ),
    ).toEqual({ plus: true, until: subEnd.toISOString(), source: "play", shared: false });
  });

  it("denies access for other grants with null currentPeriodEnd while allowing manual", () => {
    const subEnd = new Date("2027-06-01T00:00:00.000Z");
    expect(
      computeEntitlement(
        [
          { source: "stripe", plan: "monthly", status: "active", currentPeriodEnd: null },
          { source: "stripe", plan: "annual", status: "active", currentPeriodEnd: null },
        ],
        now,
      ),
    ).toEqual({ plus: false, until: null, source: null, shared: false });

    // A malformed null-period-end subscription never overrides a real dated grant
    expect(
      computeEntitlement(
        [
          { source: "stripe", plan: "monthly", status: "active", currentPeriodEnd: null },
          { source: "app_store", plan: "annual", status: "active", currentPeriodEnd: subEnd },
        ],
        now,
      ),
    ).toEqual({ plus: true, until: subEnd.toISOString(), source: "app_store", shared: false });

    expect(
      computeEntitlement(
        [{ source: "manual", plan: "manual", status: "active", currentPeriodEnd: null }],
        now,
      ),
    ).toEqual({ plus: true, until: null, source: "manual", shared: false });
  });
});

describe("mapStripeSubscriptionStatus", () => {
  it("keeps active and past_due active, and ends canceled, unpaid, incomplete_expired, etc.", () => {
    expect(mapStripeSubscriptionStatus("active")).toEqual({ status: "active", endedReason: null });
    expect(mapStripeSubscriptionStatus("past_due")).toEqual({
      status: "active",
      endedReason: null,
    });
    for (const ended of ["canceled", "unpaid", "incomplete_expired", "incomplete", "paused"]) {
      expect(mapStripeSubscriptionStatus(ended)).toEqual({ status: "ended", endedReason: ended });
    }
  });
});

describe("computeEntitlement tie-breaking", () => {
  it("keeps the earlier grant's source when two timed grants end at the exact same instant", () => {
    const now = new Date("2026-06-01T00:00:00.000Z");
    const sameEnd = new Date("2026-07-01T00:00:00.000Z");
    expect(
      computeEntitlement(
        [
          { source: "stripe", plan: "monthly", status: "active", currentPeriodEnd: sameEnd },
          { source: "app_store", plan: "monthly", status: "active", currentPeriodEnd: sameEnd },
        ],
        now,
      ),
    ).toEqual({
      plus: true,
      until: sameEnd.toISOString(),
      source: "stripe",
      shared: false,
    });
  });
});

describe("computeEntitlement with a Stripe grant and a store grant", () => {
  const now = new Date("2026-12-20T12:00:00.000Z");

  it("keeps Plus from the store when the Stripe subscription has ended, and the reverse", () => {
    const storeEnd = new Date("2027-01-20T12:00:00.000Z");
    const stripeEnd = new Date("2027-02-01T00:00:00.000Z");
    expect(
      computeEntitlement(
        [
          { source: "stripe", plan: "monthly", status: "ended", currentPeriodEnd: stripeEnd },
          { source: "play", plan: "monthly", status: "active", currentPeriodEnd: storeEnd },
        ],
        now,
      ),
    ).toEqual({ plus: true, until: storeEnd.toISOString(), source: "play", shared: false });
    expect(
      computeEntitlement(
        [
          { source: "app_store", plan: "annual", status: "ended", currentPeriodEnd: storeEnd },
          { source: "stripe", plan: "annual", status: "active", currentPeriodEnd: stripeEnd },
        ],
        now,
      ),
    ).toEqual({ plus: true, until: stripeEnd.toISOString(), source: "stripe", shared: false });
  });

  it("gives no Plus when the store grant was refunded and the Stripe period is over", () => {
    // Stripe ended one second before now; the refunded store grant is status ended, whatever its date.
    const later = new Date("2027-06-01T00:00:00.000Z");
    expect(
      computeEntitlement(
        [
          {
            source: "stripe",
            plan: "monthly",
            status: "active",
            currentPeriodEnd: new Date("2026-12-20T11:59:59.000Z"),
          },
          { source: "app_store", plan: "annual", status: "ended", currentPeriodEnd: later },
        ],
        now,
      ),
    ).toEqual({ plus: false, until: null, source: null, shared: false });
  });
});

const annualGrant = (end: string, status: "active" | "ended" = "active") => ({
  source: "stripe" as const,
  plan: "annual" as const,
  status,
  currentPeriodEnd: new Date(end),
});

describe("resolveEntitlement", () => {
  const now = new Date("2026-12-22T12:00:00.000Z");
  const none = { plus: false, until: null, source: null, shared: false };

  it("gives the second person Plus until the payer's own plan ends, without saying how it is paid", () => {
    expect(
      resolveEntitlement(
        [],
        { grants: [annualGrant("2027-06-01T00:00:00.000Z")], endsAt: null },
        now,
      ),
    ).toEqual({ plus: true, until: "2027-06-01T00:00:00.000Z", source: null, shared: true });
  });

  it("ends at the earlier of the payer's plan and the notice of a person they removed", () => {
    const grants = [annualGrant("2027-01-01T00:00:00.000Z")];
    const until = (endsAt: string) =>
      resolveEntitlement([], { grants, endsAt: new Date(endsAt) }, now);
    expect(until("2026-12-30T00:00:00.000Z").until).toBe("2026-12-30T00:00:00.000Z");
    expect(until("2027-01-05T00:00:00.000Z").until).toBe("2027-01-01T00:00:00.000Z");
    // The notice runs out at exactly now.
    expect(until("2026-12-22T12:00:00.000Z")).toEqual(none);
  });

  it("gives nothing once the payer's plan has ended", () => {
    for (const g of [
      annualGrant("2026-12-22T12:00:00.000Z"),
      annualGrant("2027-06-01T00:00:00.000Z", "ended"),
    ]) {
      expect(resolveEntitlement([], { grants: [g], endsAt: null }, now)).toEqual(none);
    }
    expect(resolveEntitlement([], null, now)).toEqual(none);
  });

  it("puts a person's own plan first, even when it ends sooner", () => {
    expect(
      resolveEntitlement(
        [annualGrant("2027-01-01T00:00:00.000Z")],
        { grants: [annualGrant("2027-06-01T00:00:00.000Z")], endsAt: null },
        now,
      ),
    ).toEqual({ plus: true, until: "2027-01-01T00:00:00.000Z", source: "stripe", shared: false });
  });
});
