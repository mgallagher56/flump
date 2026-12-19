// @vitest-environment node
import {
  buildRetirementPlanInput,
  calculateRetirementPlan,
  DEFAULT_FINANCIAL_BASELINE,
  retirementArgsFromContextInput,
  workplacePensionFromProfile,
} from "@flump/finance-engine";
import type { BuildContextPackInput, RetirementSavedPlanInput } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  isSelfEmployedFromLoader,
  retirementArgsFromLoader,
  workplaceSalaryNotSetFromLoader,
} from "./retirementInput";

const NOW = new Date("2026-11-17T12:00:00Z");

const plan: RetirementSavedPlanInput = {
  retirementAge: 60,
  planToAge: 85,
  target: {
    kind: "budget",
    lineSettings: [{ budgetEntryId: "b1", status: { kind: "changes", monthlyAmount: 300 } }],
  },
  housingOverride: null,
  statePensionAge: 67,
  statePensionAnnualForecastGbp: null,
  statePensionQualifyingYears: 30,
  growthRates: { lower: 0.03, middle: 0.05, higher: 0.07 },
  inflationRate: 0.025,
  cashSavingsNominalRate: null,
  realRentGrowthRate: 0,
  excludedAccountIds: ["isa"],
};

const accounts = [
  { id: "pen", name: "Pension", type: "Pension", balance: 80_000, monthlyContribution: 400 },
  { id: "isa", name: "ISA", type: "ISA", balance: 20_000, monthlyContribution: 100 },
  {
    id: "sav",
    name: "Joint saver",
    type: "Saving",
    balance: 30_000,
    monthlyContribution: 200,
    interestRate: 4,
    ownership: "joint",
    sharePercent: 40,
  },
  {
    id: "mort",
    name: "Mortgage",
    type: "Mortgage",
    balance: -150_000,
    interestRate: 4.2,
    monthlyContribution: 900,
    termMonths: 240,
    ownership: "joint",
  },
];

const budgetEntries = [
  {
    id: "b1",
    category: "food",
    name: "Food",
    amount: 500,
    frequency: "monthly",
    isIncome: false,
    isEssential: true,
  },
  {
    id: "b2",
    category: "transport",
    name: "Car",
    amount: 200,
    frequency: "monthly",
    isIncome: false,
    isEssential: false,
  },
];

describe("retirement input parity: web page and MCP tools", () => {
  it("gives identical figures from the same saved data", () => {
    const web = buildRetirementPlanInput(
      retirementArgsFromLoader(
        {
          userProfile: {
            birthYear: 1981,
            housingStatus: "mortgage",
            monthlyHousingCost: 900,
            taxRegion: "SCOTLAND",
          },
          accounts,
          budgetEntries,
          retirementPlan: plan,
        },
        NOW,
      ),
    );
    const mcpData: BuildContextPackInput = {
      baseline: { ...DEFAULT_FINANCIAL_BASELINE, userId: "u1", housingStatus: "MORTGAGE" },
      accounts,
      budgetEntries,
      profileFacts: {
        annualSalary: null,
        employmentType: null,
        taxRegion: "SCOTLAND",
        studentLoanPlans: null,
        pensionPercent: null,
        isSalarySacrifice: null,
        housingStatus: "mortgage",
        monthlyHousingCost: 900,
      },
      netWorthBasis: { countProperty: true, countStudentLoan: false, countPension: true },
      retirementPlan: plan,
      birthYear: 1981,
    };
    const mcp = buildRetirementPlanInput(retirementArgsFromContextInput(mcpData, NOW));

    expect(web.ok && mcp.ok).toBe(true);
    if (!web.ok || !mcp.ok) {
      return;
    }
    expect(web.input).toEqual(mcp.input);
    // The saved tax region reaches both the same way (income tax in retirement, E33 S6).
    expect(web.input.tax).toEqual({
      withdrawalMethod: "ufpls",
      taxYear: "2026/27",
      region: "SCOTLAND",
    });
    expect(calculateRetirementPlan(web.input)).toEqual(calculateRetirementPlan(mcp.input));
  });

  it("passes the saved workplace pension from the profile, the same as the MCP context", () => {
    const pension = {
      annualSalary: 50_000,
      pensionPercent: 6,
      pensionEmployerPercent: 4,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: true,
    };
    const userProfile = {
      birthYear: 1981,
      housingStatus: "renting",
      monthlyHousingCost: 900,
      ...pension,
    };
    const webArgs = retirementArgsFromLoader(
      { userProfile, accounts, budgetEntries, retirementPlan: plan },
      NOW,
    );
    expect(webArgs.workplacePension).toEqual(workplacePensionFromProfile(pension));
    expect(webArgs.workplacePension?.employeePercent).toBe(6);

    const web = buildRetirementPlanInput(webArgs);
    const mcp = buildRetirementPlanInput(
      retirementArgsFromContextInput(
        {
          baseline: { ...DEFAULT_FINANCIAL_BASELINE, userId: "u1", housingStatus: "RENTING" },
          accounts,
          budgetEntries,
          netWorthBasis: { countProperty: true, countStudentLoan: false, countPension: true },
          profileFacts: {
            annualSalary: 50_000,
            employmentType: null,
            taxRegion: null,
            studentLoanPlans: null,
            pensionPercent: 6,
            isSalarySacrifice: true,
            housingStatus: "renting",
            monthlyHousingCost: 900,
          },
          retirementPlan: plan,
          birthYear: 1981,
          workplacePension: workplacePensionFromProfile(pension),
        },
        NOW,
      ),
    );
    expect(web.ok && mcp.ok).toBe(true);
    if (!web.ok || !mcp.ok) {
      return;
    }
    expect(web.input).toEqual(mcp.input);
    expect(calculateRetirementPlan(web.input).workplacePension).not.toBeNull();
  });

  it("has no workplace pension without a saved salary", () => {
    const args = retirementArgsFromLoader(
      { userProfile: { birthYear: 1981 }, accounts, budgetEntries, retirementPlan: plan },
      NOW,
    );
    expect(args.workplacePension).toBeNull();
  });

  it("has no workplace pension for a saved self-employed or other employment type", () => {
    for (const employmentType of ["self-employed", "other"] as const) {
      const args = retirementArgsFromLoader(
        {
          userProfile: { birthYear: 1981, annualSalary: 50_000, pensionPercent: 6, employmentType },
          accounts,
          budgetEntries,
          retirementPlan: plan,
        },
        NOW,
      );
      expect(args.workplacePension, employmentType).toBeNull();
    }
  });
});

describe("workplaceSalaryNotSetFromLoader", () => {
  it("is true for a saved rate with no salary, false otherwise", () => {
    expect(workplaceSalaryNotSetFromLoader({ pensionPercent: 5, annualSalary: null })).toBe(true);
    expect(workplaceSalaryNotSetFromLoader({ pensionPercent: 5, annualSalary: 30_000 })).toBe(
      false,
    );
    expect(workplaceSalaryNotSetFromLoader({ pensionPercent: null, annualSalary: null })).toBe(
      false,
    );
    expect(
      workplaceSalaryNotSetFromLoader({ pensionPercent: 5, employmentType: "self-employed" }),
    ).toBe(false);
    expect(workplaceSalaryNotSetFromLoader(null)).toBe(false);
  });
});

describe("isSelfEmployedFromLoader", () => {
  it("is true only for a saved self-employed employment type", () => {
    expect(isSelfEmployedFromLoader({ employmentType: "self-employed" })).toBe(true);
    expect(isSelfEmployedFromLoader({ employmentType: "employed" })).toBe(false);
    expect(isSelfEmployedFromLoader({ employmentType: "other" })).toBe(false);
    expect(isSelfEmployedFromLoader({ employmentType: null })).toBe(false);
    expect(isSelfEmployedFromLoader(null)).toBe(false);
  });
});
