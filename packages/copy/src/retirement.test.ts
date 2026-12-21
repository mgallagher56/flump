import { describe, expect, it } from "vite-plus/test";
import {
  ageInputError,
  extraMonthlyInputError,
  PLAN_DETAILS,
  planDetailsSummary,
} from "./retirement.js";

describe("the Retirement plan page's words", () => {
  it("says the typed-input errors with their limits", () => {
    expect(ageInputError(44, 80)).toBe("Enter an age from 44 to 80.");
    expect(extraMonthlyInputError("£2,000")).toBe(
      "Enter a whole number of pounds from £0 to £2,000.",
    );
  });

  it("describes the plan details, with and without the save sentence", () => {
    expect(PLAN_DETAILS.description).toBe(
      "These saved details make the estimate. Nothing changes until you select Save plan.",
    );
    expect(PLAN_DETAILS.readOnlyDescription).toBe("These saved details make the estimate.");
  });

  it("summarises a saved plan with a typed target", () => {
    expect(
      planDetailsSummary({
        retirementAge: 62,
        planToAge: 90,
        target: { kind: "typed", yearlyAmount: 24_000 },
      }),
    ).toBe("Retirement age 62. Until age 90. Target £24,000 a year.");
  });

  it("summarises a budget target and leaves out unsaved ages", () => {
    expect(planDetailsSummary({ target: { kind: "budget" } })).toBe(
      "Target from your budget lines.",
    );
    expect(planDetailsSummary({ retirementAge: 62, planToAge: null, target: null })).toBe(
      "Retirement age 62.",
    );
  });

  it("asks for the facts when none are saved", () => {
    const empty = "Add your retirement age and target to see an estimate.";
    expect(planDetailsSummary(null)).toBe(empty);
    expect(planDetailsSummary({ retirementAge: null, planToAge: null, target: null })).toBe(empty);
  });
});
