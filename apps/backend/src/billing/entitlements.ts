import type {
  EntitlementSource,
  EntitlementStatus,
  EntitlementsResponse,
} from "@flump/api-contract";

export interface EntitlementGrantLike {
  source: EntitlementSource;
  status: EntitlementStatus;
  currentPeriodEnd: Date | null;
}

/**
 * Computes the caller's effective Flump Plus entitlement from their grants.
 *
 * Rules:
 * - A grant is active iff `status === "active"` and (`currentPeriodEnd === null` or
 *   `currentPeriodEnd > now`). A period ending at exact `now` is no longer active.
 * - Any active lifetime grant (`currentPeriodEnd === null`) gives `until: null` and wins `source`.
 * - Otherwise the active grant with the latest `currentPeriodEnd` determines `until` and `source`.
 */
export function computeEntitlement(
  grants: ReadonlyArray<EntitlementGrantLike>,
  now: Date = new Date(),
): EntitlementsResponse {
  const nowMs = now.getTime();
  let best: { source: EntitlementSource; currentPeriodEnd: Date } | null = null;
  for (const grant of grants) {
    if (grant.status !== "active") {
      continue;
    }
    if (grant.currentPeriodEnd === null) {
      return { plus: true, until: null, source: grant.source };
    }
    if (
      grant.currentPeriodEnd.getTime() > nowMs &&
      (best === null || grant.currentPeriodEnd.getTime() > best.currentPeriodEnd.getTime())
    ) {
      best = { source: grant.source, currentPeriodEnd: grant.currentPeriodEnd };
    }
  }
  if (best === null) {
    return { plus: false, until: null, source: null };
  }
  return {
    plus: true,
    until: best.currentPeriodEnd.toISOString(),
    source: best.source,
  };
}

interface MappedSubscriptionStatus {
  status: EntitlementStatus;
  endedReason: string | null;
}

/**
 * Maps a Stripe subscription status to our entitlement grant status.
 * `active` and `past_due` keep access until `current_period_end` (`cancel_at_period_end` stays
 * `active` until period end); `canceled`, `unpaid`, `incomplete_expired`, etc. end it.
 */
export function mapStripeSubscriptionStatus(stripeStatus: string): MappedSubscriptionStatus {
  if (stripeStatus === "active" || stripeStatus === "past_due") {
    return { status: "active", endedReason: null };
  }
  return { status: "ended", endedReason: stripeStatus };
}
