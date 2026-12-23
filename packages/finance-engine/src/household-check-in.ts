import { isCheckInLiability } from "./check-in.js";
import type { CheckInStep, SnapshotAccountInput } from "./check-in.js";

/** One joint account the other household member shares (`GET /household/check-in`, E34 C5). */
export interface HouseholdCheckInAccountInput {
  ref: string;
  name: string;
  type: string;
  /** What their record holds for the month, as the user sees it, or null. */
  balance?: number | null;
}

/** What the household can offer one step of the check-in. */
export interface HouseholdCheckInOffer {
  /** The shared accounts of the same kind this one could be: never a guess at which. */
  choices: ReadonlyArray<HouseholdCheckInAccountInput>;
  /** The one the person matched, or null. */
  matched: HouseholdCheckInAccountInput | null;
  /**
   * The matched account's balance to offer, or null for none. Never an overdrawn one: the
   * check-in's field takes no negative figure, so it would be saved as £0.
   */
  balance: number | null;
}

/**
 * What the household offers a joint account's step (E34 C5), or null when there is nothing: the
 * account is not joint, or nothing of its kind (money, or a debt) is shared. The person matches the
 * two themselves and uses the balance themselves; nothing here fills a figure in.
 */
export function selectHouseholdCheckInOffer(
  step: Pick<CheckInStep, "accountId" | "isLiability">,
  account: Pick<SnapshotAccountInput, "ownership"> | undefined,
  /** The month being checked in, "YYYY-MM". */
  month: string,
  household: {
    month: string;
    accounts: ReadonlyArray<HouseholdCheckInAccountInput>;
    matches: ReadonlyArray<{ accountId: string; ref: string }>;
  } | null,
): HouseholdCheckInOffer | null {
  // Around a month's end the answer can be for the other month: its balances are not this one's.
  if (!household || household.month !== month || account?.ownership !== "joint") {
    return null;
  }
  const choices = household.accounts.filter((a) => isCheckInLiability(a.type) === step.isLiability);
  if (choices.length === 0) {
    return null;
  }
  const ref = household.matches.find((m) => m.accountId.toLowerCase() === step.accountId)?.ref;
  const matched = choices.find((c) => c.ref === ref) ?? null;
  const balance = matched?.balance ?? null;
  return { choices, matched, balance: balance !== null && balance >= 0 ? balance : null };
}
