// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { getTaxFeatureVerification } from "./tax-year-verification.js";
import { SUPPORTED_UK_TAX_YEARS } from "./types.js";
import type { UkTakeHomeFeature } from "./uk-take-home-core.js";
import { tableFeatureStatus, UK_TAKE_HOME_FEATURE_SIGNOFF } from "./uk-take-home-signoff-table.js";

const FEATURES: ReadonlyArray<UkTakeHomeFeature> = ["core", "whatIf", "hicbc", "scheduled"];

describe("the take-home sign-off table", () => {
  it("lists every supported year, and only those", () => {
    expect(Object.keys(UK_TAKE_HOME_FEATURE_SIGNOFF).sort()).toEqual(
      [...SUPPORTED_UK_TAX_YEARS].sort(),
    );
  });

  // The catalogue is the one source: when a vector is signed, or a year stops being provisional,
  // this fails until the table says the same.
  it.each(SUPPORTED_UK_TAX_YEARS.flatMap((y) => FEATURES.map((f) => [y, f] as const)))(
    "%s %s matches the signed vector catalogue",
    (year, feature) => {
      expect(tableFeatureStatus(year, feature)).toBe(getTaxFeatureVerification(year, feature));
    },
  );

  it("a provisional year is never verified", () => {
    expect(Object.values(UK_TAKE_HOME_FEATURE_SIGNOFF["2027/28"])).toEqual([
      "unverified",
      "unverified",
      "unverified",
      "unverified",
    ]);
  });
});
