/**
 * Each take-home feature's sign-off status by rates year, as a plain table, so the mobile app's
 * narrow entries can label a take-home result without bundling the vector catalogue (E12 S12,
 * ruling 1). The catalogue stays the one source: `uk-take-home-signoff-table.test.ts` fails when
 * a status here differs from `getTaxFeatureVerification`, so signing a vector, or a year leaving
 * PROVISIONAL_UK_TAX_YEARS at Royal Assent, is followed by the same change here.
 */

import type { UkTaxYear } from "./types.js";
import { computeUkTakeHomeCore } from "./uk-take-home-core.js";
import type {
  UkIncomeScenario,
  UkTakeHomeFeature,
  UkTakeHomeOptions,
} from "./uk-take-home-core.js";
import { labelTakeHome } from "./uk-take-home-label.js";
import type { UkTakeHomeBreakdown } from "./uk-take-home-label.js";

type Status = "verified" | "unverified";

const SIGNED_BEFORE_SCHEDULED: Record<UkTakeHomeFeature, Status> = {
  core: "verified",
  whatIf: "verified",
  hicbc: "verified",
  scheduled: "unverified",
};

export const UK_TAKE_HOME_FEATURE_SIGNOFF: Readonly<
  Record<UkTaxYear, Readonly<Record<UkTakeHomeFeature, Status>>>
> = {
  "2020/21": SIGNED_BEFORE_SCHEDULED,
  "2021/22": SIGNED_BEFORE_SCHEDULED,
  "2022/23": SIGNED_BEFORE_SCHEDULED,
  "2023/24": SIGNED_BEFORE_SCHEDULED,
  "2024/25": SIGNED_BEFORE_SCHEDULED,
  "2025/26": SIGNED_BEFORE_SCHEDULED,
  "2026/27": { core: "verified", whatIf: "verified", hicbc: "verified", scheduled: "verified" },
  // Provisional: announced, not yet law, so never verified (ruling B, 20 November 2026).
  "2027/28": {
    core: "unverified",
    whatIf: "unverified",
    hicbc: "unverified",
    scheduled: "unverified",
  },
};

/** A feature's status from the table. */
export const tableFeatureStatus = (year: UkTaxYear, feature: UkTakeHomeFeature): Status =>
  UK_TAKE_HOME_FEATURE_SIGNOFF[year][feature];

/** `computeUkTakeHome`'s breakdown, labelled from the table in place of the vector catalogue. */
export function computeUkTakeHomeLabelled(
  s: UkIncomeScenario,
  opts: UkTakeHomeOptions = {},
): UkTakeHomeBreakdown {
  return labelTakeHome(computeUkTakeHomeCore(s, opts), tableFeatureStatus);
}
