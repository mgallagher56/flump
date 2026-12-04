/**
 * The take-home breakdown with its vector sign-off label (E25-T5). The figures come from the one
 * take-home core (`uk-take-home-core.ts`); this module adds `verification`, the sign-off status of
 * each feature the result rests on, from the tax sign-off table generated from the signed vectors,
 * and counts an unsigned feature in `isUnverifiedEstimate`. Web, the backend and MCP import from
 * here, so they keep the same check from the same table (E12 S5b split the core out so the mobile
 * app need not bundle it).
 */

import { getTaxFeatureVerification } from "./tax-year-verification.js";
import type { UkTaxYear } from "./types.js";
import { computeUkTakeHomeCore } from "./uk-take-home-core.js";
import type {
  UkIncomeScenario,
  UkTakeHomeFeature,
  UkTakeHomeOptions,
} from "./uk-take-home-core.js";
import { labelTakeHome } from "./uk-take-home-label.js";
import type { UkTakeHomeBreakdown } from "./uk-take-home-label.js";

export * from "./uk-take-home-core.js";
export type { UkFeatureVerification, UkTakeHomeBreakdown } from "./uk-take-home-label.js";

// The sign-off table is static, so each (year, feature) status is worked out once. The curve
// calls the core hundreds of times.
const verificationCache = new Map<string, "verified" | "unverified">();
function featureVerification(
  year: UkTaxYear,
  feature: UkTakeHomeFeature,
): "verified" | "unverified" {
  const key = `${year}|${feature}`;
  let status = verificationCache.get(key);
  if (status === undefined) {
    status = getTaxFeatureVerification(year, feature);
    verificationCache.set(key, status);
  }
  return status;
}

export function computeUkTakeHome(
  s: UkIncomeScenario,
  opts: UkTakeHomeOptions = {},
): UkTakeHomeBreakdown {
  return labelTakeHome(computeUkTakeHomeCore(s, opts), featureVerification);
}
