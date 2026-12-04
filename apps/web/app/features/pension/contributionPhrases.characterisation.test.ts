// @vitest-environment node
import {
  contributionMonthlyHint,
  contributionPercentHint,
  contributionRateText,
  contributionSliderHelper,
  MAX_CONTRIBUTION_PERCENT,
} from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";

/**
 * The four contribution phrases and the what-if ceiling as web words them today, pinned before
 * they move into the engine (E12 S12 PR A). Only the import may change after the move.
 */

const pounds = (n: number) => `£${Math.round(n)}`;

describe("the contribution phrases", () => {
  it("the percentage hint: up to two places, none without a rate", () => {
    expect(contributionPercentHint(5)).toBe("5% of salary");
    // 5.125 to two places is 5.13 (en-GB, half away from zero).
    expect(contributionPercentHint(5.125)).toBe("5.13% of salary");
    expect(contributionPercentHint(null)).toBeUndefined();
    expect(contributionPercentHint(Number.NaN)).toBeUndefined();
  });

  it("the monthly hint: About, none without pounds", () => {
    expect(contributionMonthlyHint(175, pounds)).toBe("About £175 a month");
    expect(contributionMonthlyHint(0, pounds)).toBe("About £0 a month");
    expect(contributionMonthlyHint(null, pounds)).toBeUndefined();
  });

  it("the slider helper: the pounds, then Edited once moved, or nothing", () => {
    expect(contributionSliderHelper(175, false, pounds)).toBe("About £175 a month.");
    expect(contributionSliderHelper(175, true, pounds)).toBe(
      "About £175 a month. Edited. Not saved.",
    );
    expect(contributionSliderHelper(null, true, pounds)).toBe("Edited. Not saved.");
    expect(contributionSliderHelper(null, false, pounds)).toBeUndefined();
  });

  it("the rate text: the pounds only beside a rate above 0", () => {
    expect(contributionRateText(5, 175, pounds)).toBe("5% of salary, about £175 a month");
    expect(contributionRateText(0, 0, pounds)).toBe("0% of salary");
    expect(contributionRateText(5, null, pounds)).toBe("5% of salary");
  });

  it("the what-if ceiling is 40%", () => {
    expect(MAX_CONTRIBUTION_PERCENT).toBe(40);
  });
});
