import { describe, expect, it } from "vite-plus/test";
import {
  answersFromAccounts,
  leftOutAsAnswers,
  leftOutProfileUpdate,
  leftOutSummary,
  leftOutTakeHome,
  NO_LEFT_OUT_VALUES,
} from "./ai-set-up-finish.js";
import { inferModules } from "./onboarding.js";

const DEC_2026 = new Date("2026-12-24T12:00:00Z");

const pages = (accounts: Parameters<typeof answersFromAccounts>[0]) =>
  inferModules({
    ...leftOutAsAnswers(NO_LEFT_OUT_VALUES, true),
    ...answersFromAccounts(accounts),
  });

describe("what the last step of set-up with an AI app saves", () => {
  it("saves nothing that was not typed, so the file's own figures stay", () => {
    expect(leftOutProfileUpdate(NO_LEFT_OUT_VALUES, true, DEC_2026)).toEqual({});
  });

  it("saves the salary, where tax is paid and the birth year", () => {
    // 34 in 2026 is a birth year of 1992.
    expect(
      leftOutProfileUpdate(
        { ...NO_LEFT_OUT_VALUES, grossSalary: 32_000, taxRegion: "ENGLAND", age: 34 },
        true,
        DEC_2026,
      ),
    ).toEqual({ annualSalary: 32_000, taxRegion: "ENGLAND", birthYear: 1992 });
  });

  it("saves take-home pay outside the UK", () => {
    const typed = { ...NO_LEFT_OUT_VALUES, monthlyTakeHome: 2000 };
    expect(leftOutProfileUpdate(typed, false, DEC_2026)).toEqual({ monthlyTakeHome: 2000 });
    expect(leftOutAsAnswers(typed, false).incomeMode).toBe("net");
  });
});

describe("take-home pay from the last step", () => {
  const typed = { ...NO_LEFT_OUT_VALUES, grossSalary: 60_000 };
  const rules = { ukRules: true, taxYear: "2026/27" } as const;
  const saved = { country: "GB", taxRegion: "SCOTLAND", onboardingCompleted: true } as const;

  it("uses the saved tax region when only the salary was asked", () => {
    // Income tax: 3,967 at 19% + 12,989 at 20% + 14,136 at 21% + 16,338 at 42% = 13,182.05.
    // National Insurance: 37,700 at 8% + 9,730 at 2% = 3,210.60. 43,607.35 / 12 = 3,633.95, shown as 3,634.
    expect(leftOutTakeHome(typed, saved, rules)).toBe(3634);
  });

  it("takes off a saved student loan", () => {
    // As above, less Plan 4: 9% of (60,000 - 33,795) = 2,358 a year. 41,249.35 / 12 = 3,437.45, shown as 3,437.
    const withLoan = { ...saved, studentLoanPlans: ["PLAN_4"] };
    expect(leftOutTakeHome(typed, withLoan, rules)).toBe(3437);
    expect(leftOutSummary(typed, withLoan, rules).values.studentLoanPlan).toBe("PLAN_4");
  });

  it.each([
    // Income tax on 57,000 after the 5% pension: 37,700 at 20% + 6,730 at 40% = 10,232.
    // National Insurance on 60,000 = 3,210.60. 60,000 - 3,000 - 13,442.60 = 43,557.40 / 12 = 3,630.
    { plans: [], monthly: 3630 },
    // Less Plan 2: 9% of (60,000 - 29,385) = 2,755 a year. 40,802.40 / 12 = 3,400.
    { plans: ["POSTGRAD", "PLAN_2"], monthly: 3400 },
  ])("takes off a saved pension, with student loans $plans", ({ plans, monthly }) => {
    const england = { ...saved, taxRegion: "ENGLAND" } as const;
    const profile = {
      ...england,
      pensionPercent: 5,
      isSalarySacrifice: false,
      studentLoanPlans: plans,
    };
    expect(leftOutTakeHome(typed, profile, rules)).toBe(monthly);
    expect(leftOutSummary(typed, profile, rules).summary.monthlyDeductions?.pension).toBe(250);
  });

  it("adds none when no pay was typed, even with a salary saved", () => {
    const paid = { ...saved, annualSalary: 60_000 };
    expect(leftOutTakeHome({ ...NO_LEFT_OUT_VALUES, age: 40 }, paid, rules)).toBe(0);
  });

  it("keeps the pay typed outside the UK as it is", () => {
    const net = { ...NO_LEFT_OUT_VALUES, monthlyTakeHome: 2000 };
    expect(leftOutTakeHome(net, { country: "FR" }, { ukRules: false })).toBe(2000);
  });
});

describe("the pages a file's accounts switch on", () => {
  it("opens Debt, Pension and Mortgage for the accounts that need them", () => {
    expect(pages([{ type: "Current" }, { type: "Credit Card" }, { type: "Pension" }])).toEqual([
      "accounts",
      "budget",
      "savings",
      "debt",
      "pension",
    ]);
    expect(pages([{ type: "Property" }])).toContain("mortgage");
    expect(pages([{ type: "Mortgage" }])).toContain("mortgage");
  });

  it("opens none of them for a current account alone", () => {
    expect(pages([{ type: "Current" }])).toEqual(["accounts", "budget", "savings"]);
  });
});
