import type {
  EntitlementPlan,
  EntitlementSource,
  EntitlementStatus,
  EntitlementsResponse,
} from "@flump/api-contract";

export interface EntitlementGrantLike {
  source: EntitlementSource;
  plan: EntitlementPlan;
  status: EntitlementStatus;
  currentPeriodEnd: Date | null;
}

const NO_PLUS: EntitlementsResponse = { plus: false, until: null, source: null, shared: false };

/**
 * The Plus somebody has: their own first, and only without any, the Plus of a plan for two that
 * somebody else pays for. So a person who also pays always sees the plan that is theirs to manage.
 */
export function resolveEntitlement(
  own: ReadonlyArray<EntitlementGrantLike>,
  /** The payer's grants for two, and when the person's place ends if the payer removed them. */
  paidByOther: { grants: ReadonlyArray<EntitlementGrantLike>; endsAt: Date | null } | null,
  now: Date = new Date(),
): EntitlementsResponse {
  const mine = computeEntitlement(own, now);
  if (mine.plus || paidByOther === null) {
    return mine;
  }
  const { grants, endsAt } = paidByOther;
  const theirs = computeEntitlement(
    grants.map((grant) => ({
      ...grant,
      currentPeriodEnd:
        endsAt !== null && grant.currentPeriodEnd !== null && endsAt < grant.currentPeriodEnd
          ? endsAt
          : grant.currentPeriodEnd,
    })),
    now,
  );
  return theirs.plus ? { ...theirs, source: null, shared: true } : NO_PLUS;
}

/**
 * Computes the caller's effective Flump Plus entitlement from their grants.
 *
 * Rules:
 * - A grant is active iff `status === "active"` and (`currentPeriodEnd === null` for
 *   the `manual` plan only, or `currentPeriodEnd > now`). A period ending at exact `now` is no
 *   longer active.
 * - An active `manual` grant (`currentPeriodEnd === null`) gives `until: null` and wins `source`.
 * - Other grants with `currentPeriodEnd === null` are ignored and grant no access.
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
      if (grant.plan === "manual") {
        return { plus: true, until: null, source: grant.source, shared: false };
      }
      continue;
    }
    if (
      grant.currentPeriodEnd.getTime() > nowMs &&
      (best === null || grant.currentPeriodEnd.getTime() > best.currentPeriodEnd.getTime())
    ) {
      best = { source: grant.source, currentPeriodEnd: grant.currentPeriodEnd };
    }
  }
  if (best === null) {
    return NO_PLUS;
  }
  return {
    plus: true,
    until: best.currentPeriodEnd.toISOString(),
    source: best.source,
    shared: false,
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
