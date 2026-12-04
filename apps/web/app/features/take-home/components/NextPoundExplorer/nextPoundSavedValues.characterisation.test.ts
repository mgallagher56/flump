// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { nextPoundSavedValues } from "./NextPoundExplorer";

/**
 * Characterisation of `nextPoundSavedValues` before it moves into the engine (E12 S14 PR A): the
 * whole object, so every field the explorer starts from is pinned, not only those the older tests
 * name. Each expected value is worked by hand in its comment.
 */
describe("nextPoundSavedValues, whole object", () => {
  it("rounds the pension pounds from the percentage", () => {
    // £41,250 at 7.5% = 3,093.75, rounded to £3,094. Unknown plan strings are dropped; the plans
    // come out in plan order whatever order they were saved in.
    expect(
      nextPoundSavedValues({
        salary: 41_250,
        taxRegion: "ENGLAND",
        studentLoanPlans: ["POSTGRAD", "not a plan", "PLAN_5"],
        isSalarySacrifice: false,
        pensionPercent: 7.5,
        taxYear: "2025/26",
      }),
    ).toEqual({
      grossPay: 41_250,
      bonus: 0,
      region: "ENGLAND_NI_WALES",
      pensionMethod: "net-pay",
      pensionAmount: 3094,
      studentLoans: "plan5+postgrad",
      childBenefit: false,
      children: 1,
      taxYear: "2025/26",
      extraPension: 0,
    });
  });

  it("rounds half a pound up", () => {
    // £30,010 at 5% = 1,500.50, rounded to £1,501.
    expect(
      nextPoundSavedValues({
        salary: 30_010,
        isSalarySacrifice: true,
        pensionPercent: 5,
        taxYear: "2026/27",
      }),
    ).toMatchObject({ pensionMethod: "salary-sacrifice", pensionAmount: 1501, studentLoans: "" });
  });

  it("keeps the example pay and no pension when the saved salary is below zero", () => {
    // Only a salary above 0 counts as saved, so -£5 keeps the £39,000 example and no pension.
    expect(
      nextPoundSavedValues({
        salary: -5,
        taxRegion: "SCOTLAND",
        studentLoanPlan: "PLAN_4",
        isSalarySacrifice: true,
        pensionPercent: 10,
        taxYear: "2024/25",
      }),
    ).toEqual({
      grossPay: 39_000,
      bonus: 0,
      region: "SCOTLAND",
      pensionMethod: "none",
      pensionAmount: 0,
      studentLoans: "plan4",
      childBenefit: false,
      children: 1,
      taxYear: "2024/25",
      extraPension: 0,
    });
  });
});
