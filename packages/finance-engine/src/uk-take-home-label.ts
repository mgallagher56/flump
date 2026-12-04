/**
 * The take-home breakdown's sign-off label, apart from where the sign-off status comes from.
 * `uk-take-home.ts` reads each feature's status from the signed vector catalogue; the mobile app's
 * narrow entries read the same statuses from `uk-take-home-signoff-table.ts`, which a test keeps
 * equal to the catalogue's, so the phone need not bundle the vectors (E12 S12, ruling 1).
 */

import type { UkTaxYear } from "./types.js";
import type { UkTakeHomeCoreBreakdown, UkTakeHomeFeature } from "./uk-take-home-core.js";

export type UkFeatureVerification = Partial<Record<UkTakeHomeFeature, "verified" | "unverified">>;

export interface UkTakeHomeBreakdown extends Omit<UkTakeHomeCoreBreakdown, "features"> {
  /** Sign-off status of each feature this result uses. */
  verification: UkFeatureVerification;
  /** True when any feature is unsigned, any rule group is unverified or any assumption is. */
  isUnverifiedEstimate: boolean;
}

/** The sign-off status of one feature in one rates year. */
export type UkFeatureStatus = (
  year: UkTaxYear,
  feature: UkTakeHomeFeature,
) => "verified" | "unverified";

/** The core breakdown with each feature's sign-off status and the unverified flag that adds. */
export function labelTakeHome(
  breakdown: UkTakeHomeCoreBreakdown,
  status: UkFeatureStatus,
): UkTakeHomeBreakdown {
  const { features, isUnverifiedEstimate, ...core } = breakdown;
  const verification: UkFeatureVerification = {};
  for (const f of features) {
    verification[f] = status(core.ratesYear, f);
  }
  return {
    ...core,
    verification,
    isUnverifiedEstimate:
      isUnverifiedEstimate || Object.values(verification).some((v) => v !== "verified"),
  };
}
