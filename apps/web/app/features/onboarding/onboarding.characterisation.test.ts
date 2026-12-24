// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { buildOnboardingSeedJobs } from "~/services/onboarding-seed";
import { buildSteps } from "../dashboard/components/SetupChecklist/SetupChecklist";
import { birthYearFromAge, isInvalidAge } from "./age";
import { deriveOnboardingSummary } from "./deriveOnboardingSummary";
import { draftFromValues, valuesFromProfile } from "./draft";
import { inferModules } from "./inferModules";
import { INITIAL_VALUES } from "./types";
import type { OnboardingValues } from "./types";
import { onboardingProfileUpdate } from "./useFinishOnboarding";
import { stepperStates } from "./useOnboardingForm";

const v = (patch: Partial<OnboardingValues>): OnboardingValues => ({ ...INITIAL_VALUES, ...patch });

describe("onboarding characterisation (before engine extraction)", () => {
  it("age validation and birth year calculation on boundaries", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    expect(birthYearFromAge(null, now)).toBeUndefined();
    expect(birthYearFromAge(15, now)).toBeUndefined();
    expect(birthYearFromAge(16, now)).toBe(2010);
    expect(birthYearFromAge(32, now)).toBe(1994);
    expect(birthYearFromAge(100, now)).toBe(1926);
    expect(birthYearFromAge(101, now)).toBeUndefined();
    expect(birthYearFromAge(32.5, now)).toBeUndefined();

    expect(isInvalidAge(null)).toBe(false);
    expect(isInvalidAge(15)).toBe(true);
    expect(isInvalidAge(16)).toBe(false);
    expect(isInvalidAge(100)).toBe(false);
    expect(isInvalidAge(101)).toBe(true);
    expect(isInvalidAge(32.5)).toBe(true);
  });

  it("summary in net take-home mode and negative equity floored in summary", () => {
    const summary = deriveOnboardingSummary(
      v({
        incomeMode: "net",
        monthlyTakeHome: 2800,
        taxRegion: "ENGLAND",
        housingStatus: "mortgage",
        monthlyHousingCost: 1100,
        propertyValue: 200_000,
        mortgageBalance: 230_000,
        monthlyOtherOutgoings: 700,
        cashSavings: 4000,
        pensionPot: 12_000,
        unsecuredDebt: 1500,
      }),
    );
    expect(summary).toEqual({
      hasIncome: true,
      canFinish: true,
      missingForFinish: null,
      missingIncome: false,
      missingRegion: false,
      monthlyTakeHome: 2800,
      annualTakeHome: 33_600,
      takeHomeNote: null,
      takeHomeRefusal: null,
      monthlyDeductions: null,
      takeHomeTyped: true,
      monthlyHousing: 1100,
      otherOutgoings: 700,
      monthlySurplus: 1000,
      homeEquity: 0,
      startingNetWorth: 14_500,
      hasNetWorthInputs: true,
    });
  });

  it("summary in gross mode matches engine take-home and tracks missing finish requirements", () => {
    const missingBoth = deriveOnboardingSummary(v({}));
    expect(missingBoth.canFinish).toBe(false);
    expect(missingBoth.missingForFinish).toBe("Enter your income and choose where you pay tax");
    expect(missingBoth.hasNetWorthInputs).toBe(false);

    const england = deriveOnboardingSummary(
      v({
        incomeMode: "gross",
        grossSalary: 45_000,
        taxRegion: "ENGLAND",
        studentLoanPlan: "PLAN_2",
        pensionPercent: 5,
        housingStatus: "renting",
        monthlyHousingCost: 950,
        monthlyOtherOutgoings: 600,
      }),
    );
    expect(england.canFinish).toBe(true);
    expect(england.takeHomeTyped).toBe(false);
    expect(england.takeHomeNote).toBe("Now includes your 5% pension and student loan");
    expect(england.monthlySurplus).toBe(england.monthlyTakeHome - 950 - 600);
  });

  it("infers modules and stepper states consistently", () => {
    expect(inferModules(v({}))).toEqual(["accounts", "budget", "savings"]);
    expect(
      inferModules(
        v({
          employmentType: "self-employed",
          housingStatus: "mortgage",
          pensionPot: 5000,
          unsecuredDebt: 200,
        }),
      ),
    ).toEqual(["accounts", "budget", "savings", "debt", "pension", "mortgage", "tax", "invoicing"]);

    expect(stepperStates({ income: "complete", housing: "skipped" }, 4)).toEqual({
      income: "complete",
      housing: "skipped",
      savings: "skipped",
    });
  });

  it("draftFromValues and valuesFromProfile round-trip answers without setting completed", () => {
    const draft = draftFromValues(
      v({
        age: 35,
        employmentType: "self-employed",
        incomeMode: "net",
        monthlyTakeHome: 2500,
        taxRegion: "SCOTLAND",
        studentLoanPlan: "PLAN_4",
        housingStatus: "own_outright",
        monthlyHousingCost: 999,
        monthlyOtherOutgoings: 450,
      }),
      { employmentAnswered: true },
    );
    expect(draft).toEqual({
      employmentType: "self-employed",
      birthYear: new Date().getFullYear() - 35,
      taxRegion: "SCOTLAND",
      studentLoanPlans: ["PLAN_4"],
      monthlyTakeHome: 2500,
      housingStatus: "own_outright",
      monthlyOtherOutgoings: 450,
    });

    const restored = valuesFromProfile({
      onboardingCompleted: false,
      country: "IE",
      ...draft,
    });
    expect(restored.incomeMode).toBe("net");
    expect(restored.monthlyTakeHome).toBe(2500);
    expect(restored.employmentType).toBe("self-employed");
    expect(restored.studentLoanPlan).toBe("PLAN_4");
    expect(restored.housingStatus).toBe("own_outright");
  });

  it("onboardingProfileUpdate handles gross vs net, blank pension, and firstRun", () => {
    const netUpdate = onboardingProfileUpdate(
      v({
        age: 40,
        incomeMode: "net",
        monthlyTakeHome: 2900,
        taxRegion: "WALES",
        housingStatus: "renting",
        monthlyHousingCost: 900,
        monthlyOtherOutgoings: 500,
      }),
      { monthlyHousing: 900, otherOutgoings: 500 },
      { firstRun: true },
    );
    expect(netUpdate).toEqual({
      birthYear: new Date().getFullYear() - 40,
      annualSalary: null,
      monthlyTakeHome: 2900,
      employmentType: "employed",
      taxRegion: "WALES",
      studentLoanPlans: [],
      housingStatus: "renting",
      monthlyHousingCost: 900,
      monthlyOtherOutgoings: 500,
      hasMortgage: false,
      isSalarySacrifice: false,
    });
    expect("pensionPercent" in netUpdate).toBe(false);

    const grossRerun = onboardingProfileUpdate(
      v({
        incomeMode: "gross",
        grossSalary: 50_000,
        taxRegion: "ENGLAND",
        pensionPercent: 4,
      }),
      { monthlyHousing: 0, otherOutgoings: 0 },
      { firstRun: false },
    );
    expect(grossRerun.annualSalary).toBe(50_000);
    expect(grossRerun.monthlyTakeHome).toBeNull();
    expect(grossRerun.pensionPercent).toBe(4);
    expect("isSalarySacrifice" in grossRerun).toBe(false);
  });

  it("buildOnboardingSeedJobs builds paired mortgage+property and linked housing entry", () => {
    const jobs = buildOnboardingSeedJobs({
      cash: 5000,
      pensionPot: 15_000,
      mortgageBalance: 200_000,
      propertyValue: 300_000,
      unsecuredDebt: 1200,
      monthlyTakeHome: 2800,
      housingStatus: "mortgage",
      monthlyHousing: 1100,
      otherOutgoings: 600,
    });
    expect(jobs.map((j) => [j.key, j.endpoint, j.enabled])).toEqual([
      ["account:Cash and emergency savings", "/accounts", true],
      ["account:Workplace and personal pension", "/accounts", true],
      ["account:Residential Mortgage", "/accounts/mortgage-with-property", true],
      ["account:Cards and loans", "/accounts", true],
      ["entry:Monthly Take-Home Income", "/budget-entries", true],
      ["entry:Mortgage Payment", "/budget-entries", true],
      ["entry:General living and outgoings", "/budget-entries", true],
    ]);
    const housingJob = jobs.find((j) => j.key === "entry:Mortgage Payment");
    expect(housingJob?.payload).toEqual({
      name: "Mortgage Payment",
      category: "housing",
      amount: 0,
      isIncome: false,
      isEssential: true,
      frequency: "monthly",
      linkKind: "housing",
    });
  });

  it("SetupChecklist buildSteps builds all six steps with expected completion flags", () => {
    const steps = buildSteps({
      hasAccounts: true,
      hasProfile: true,
      hasBudget: false,
      hasSavings: false,
      hasPension: false,
      hasMortgageAccount: false,
      hasRunForecast: false,
      hasTax: false,
      completedSteps: ["savings"],
    });
    expect(steps.map((s) => [s.key, s.isComplete, s.actionLabel])).toEqual([
      ["budget", false, "Add spending"],
      ["accounts", true, "Add account"],
      ["savings", true, "Add savings rates"],
      ["pension", false, "Add pension details"],
      ["mortgage", false, "Add mortgage details"],
      ["tax", false, "Open Self Assessment"],
    ]);
  });
});
