import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { loadFinancialPicture, profileFactsFromProfile } from "@flump/finance-engine";
import type { BuildContextPackInput } from "@flump/finance-engine";
import { describe, expect, it, vi } from "vite-plus/test";
import { notSharedMissing } from "../../data-access.js";
import { inMemoryPictureSource } from "../../provider/in-memory.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { getBudgetSummaryResult } from "./getBudgetSummary.js";
import { getFinancialSnapshotResult } from "./getFinancialSnapshot.js";
import { getRetirementPictureResult } from "./getRetirementPicture.js";
import { getTaxYearPositionResult } from "./getTaxYearPosition.js";

/**
 * AI data access, fail closed: the salary is "Income and profile details". While that set is not
 * shared, the salary and every figure worked out from it are null in the other sets' tools, and
 * missing[] names the set to share.
 */
const ALL = [...AI_DATA_SETS];
const WITHOUT_PROFILE = AI_DATA_SETS.filter((set) => set !== "profile");

async function call<T extends Parameters<typeof callResult>[0]>(
  schema: T,
  data: BuildContextPackInput,
  dataSets: ReadonlyArray<AiDataSet>,
  tool: string,
  args: { taxYear?: string; responseFormat?: string } = {},
) {
  const h = await connectTestClient(data, { dataAccess: { dataSets, showPersonalDetails: true } });
  try {
    return await callResult(schema, h, tool, args);
  } finally {
    await h.close();
  }
}

const food = {
  id: "food",
  category: "expenses",
  name: "Food",
  amount: 300,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
};

// A typed take-home pay of £2,400 a month (no salary) and a budget with no income entry: the
// budget's income is the linked take-home line, so income 2,400 and left over 2,400 - 300 = 2,100.
const takeHomeBudget: BuildContextPackInput = {
  ...emptyUser,
  profileFacts: { ...profileFactsFromProfile(null), monthlyTakeHome: 2400 },
  budgetEntries: [food],
};

describe("get_budget_summary leaves the take-home line out while the profile is not shared", () => {
  it("counts the take-home line when the profile is shared", async () => {
    const e = await call(getBudgetSummaryResult, takeHomeBudget, ALL, "get_budget_summary");
    expect(e.result.monthlyIncomeGbp).toBe(2400);
    expect(e.result.monthlySurplusBeforeDebtGbp).toBe(2100);
  });

  it("nulls income and left over, keeps spending, and names the profile set", async () => {
    const e = await call(
      getBudgetSummaryResult,
      takeHomeBudget,
      WITHOUT_PROFILE,
      "get_budget_summary",
      { responseFormat: "detailed" },
    );
    expect(e.result.monthlyIncomeGbp).toBeNull();
    expect(e.result.monthlySurplusBeforeDebtGbp).toBeNull();
    expect(e.result.essentialMonthlyGbp).toBe(300);
    expect(e.result.entries?.map((x) => x.monthlyGbp)).toEqual([300]);
    expect(e.missing).toEqual([
      notSharedMissing("profile", "monthlyIncomeGbp,monthlySurplusBeforeDebtGbp"),
    ]);
    expect(JSON.stringify(e)).not.toContain("2400");
  });

  it("says a total is left out only when one is", async () => {
    // Rent of £950, saved in the profile, is an essential line the profile set hides.
    const renting: BuildContextPackInput = {
      ...takeHomeBudget,
      profileFacts: {
        ...profileFactsFromProfile(null),
        monthlyTakeHome: 2400,
        housingStatus: "renting",
        monthlyHousingCost: 950,
      },
      budgetEntries: [food, { ...food, id: "rent", name: "Rent", linkKind: "housing" }],
    };
    const shared = await call(getBudgetSummaryResult, renting, ALL, "get_budget_summary");
    expect(shared.result.essentialMonthlyGbp).toBe(1250);
    expect(shared.result.notes[0]).toMatch(/add up to those three totals/);
    const hidden = await call(
      getBudgetSummaryResult,
      renting,
      WITHOUT_PROFILE,
      "get_budget_summary",
    );
    expect(hidden.result.essentialMonthlyGbp).toBeNull();
    expect(hidden.result.notes[0]).toMatch(/not shared is left out/);
  });

  it("drops a saved take-home offer but keeps the budget's own income", async () => {
    // The budget has its own £2,000 income entry, so the saved take-home is only offered.
    const data = {
      ...takeHomeBudget,
      budgetEntries: [
        food,
        { ...food, id: "pay", category: "income", name: "Pay", amount: 2000, isIncome: true },
      ],
    };
    const shared = await call(getBudgetSummaryResult, data, ALL, "get_budget_summary");
    expect(shared.result.savedFiguresNotInBudget.map((f) => f.monthlyGbp)).toEqual([2400]);
    const off = await call(getBudgetSummaryResult, data, WITHOUT_PROFILE, "get_budget_summary");
    expect(off.result.savedFiguresNotInBudget).toEqual([]);
    // 2,000 income less 300 food = 1,700: budget data only, so it stays.
    expect(off.result.monthlyIncomeGbp).toBe(2000);
    expect(off.result.monthlySurplusBeforeDebtGbp).toBe(1700);
    expect(JSON.stringify(off)).not.toContain("2400");
  });
});

describe("get_financial_snapshot nulls income from the take-home line while the profile is not shared", () => {
  it("nulls income and left over and names the profile set", async () => {
    const on = await call(
      getFinancialSnapshotResult,
      takeHomeBudget,
      ALL,
      "get_financial_snapshot",
    );
    expect(on.result.monthlyIncomeGbp).toBe(2400);
    const off = await call(
      getFinancialSnapshotResult,
      takeHomeBudget,
      WITHOUT_PROFILE,
      "get_financial_snapshot",
    );
    expect(off.result.monthlyIncomeGbp).toBeNull();
    expect(off.result.monthlySurplusAfterStoredMinimumsGbp).toBeNull();
    expect(off.missing).toContainEqual(
      notSharedMissing("profile", "monthlyIncomeGbp,monthlySurplusAfterStoredMinimumsGbp"),
    );
    expect(JSON.stringify(off)).not.toContain("2400");
  });

  it("answers a budget with no essentials, which has no breathing room to give", async () => {
    const e = await call(
      getFinancialSnapshotResult,
      {
        ...takeHomeBudget,
        budgetEntries: [{ ...food, name: "Gym", amount: 40, isEssential: false }],
      },
      WITHOUT_PROFILE,
      "get_financial_snapshot",
    );
    expect(e.result.emergencyRunwayMonths).toBeNull();
    expect(e.provenance.monthlyIncomeGbp).toBe("not_shared");
    expect(e.missing).toContainEqual(
      notSharedMissing("profile", "monthlyIncomeGbp,monthlySurplusAfterStoredMinimumsGbp"),
    );
  });

  it("nulls breathing room only when the hidden take-home is income the user keeps", async () => {
    // £1,200 in cash and £300 of essentials: 1,200 / 300 = 4 months, with no kept income.
    const data: BuildContextPackInput = {
      ...takeHomeBudget,
      accounts: [{ id: "c", name: "Current", type: "Current", balance: 1200 }],
    };
    const e = await call(
      getFinancialSnapshotResult,
      data,
      WITHOUT_PROFILE,
      "get_financial_snapshot",
    );
    expect(e.result.emergencyRunwayMonths).toBe(4);
    expect(e.result.monthlyEssentialSpendGbp).toBe(300);
    expect(e.provenance).toMatchObject({
      monthlyIncomeGbp: "not_shared",
      monthlySurplusAfterStoredMinimumsGbp: "not_shared",
      emergencyRunwayMonths: "account_balances_and_budget_entries",
    });

    // Kept if pay stopped, the £2,400 would show through the months, so they are hidden too. The
    // choice is on the saved profile, which the backend's provider reads.
    const { picture } = await loadFinancialPicture(
      {
        ...inMemoryPictureSource(data),
        profile: async () => ({
          monthlyTakeHome: 2400,
          breathingRoomKeptIncomeIds: ["linked:take-home"],
        }),
      },
      { asOf: new Date("2026-12-01T09:00:00.000Z") },
    );
    const h = await connectTestClient(data, {
      dataAccess: { dataSets: WITHOUT_PROFILE, showPersonalDetails: true },
    });
    vi.spyOn(h.provider, "getUserFinancialData").mockResolvedValue({ ...data, picture });
    const kept = await callResult(getFinancialSnapshotResult, h, "get_financial_snapshot", {});
    await h.close();
    expect(kept.result.emergencyRunwayMonths).toBeNull();
    expect(kept.result.monthlyEssentialSpendGbp).toBe(300);
    expect(kept.provenance.emergencyRunwayMonths).toBe("not_shared");
    expect(kept.missing).toContainEqual(
      notSharedMissing(
        "profile",
        "monthlyIncomeGbp,monthlySurplusAfterStoredMinimumsGbp,emergencyRunwayMonths",
      ),
    );
  });
});

describe("get_tax_year_position leaves the salary out while the profile is not shared", () => {
  // Salary £36,000 and one self-employed sale of £5,000 in 2025/26. Trading profit is the larger
  // of the trading allowance (£1,000) and the recorded costs (none) off the income: 5,000 - 1,000
  // = 4,000. Total income with the salary: 36,000 + 4,000 = 40,000.
  const data: BuildContextPackInput = {
    ...emptyUser,
    profileFacts: {
      ...profileFactsFromProfile(null),
      annualSalary: 36_000,
      employmentType: "employed",
    },
    taxRecords: [
      {
        id: "t1",
        type: "income",
        source: "self-employed",
        category: "self_employed_income",
        name: "Job",
        amount: 5000,
        frequency: "one-off",
        date: "2025-06-01",
        endDate: null,
        notes: null,
      },
    ],
  };

  it("counts the salary when the profile is shared", async () => {
    const e = await call(getTaxYearPositionResult, data, ALL, "get_tax_year_position", {
      taxYear: "2025/26",
    });
    expect(e.result.income.payeSalaryGbp).toBe(36_000);
    expect(e.result.income.totalGbp).toBe(40_000);
  });

  it("nulls the salary and every figure that needs total income, and keeps the records' income", async () => {
    const e = await call(getTaxYearPositionResult, data, WITHOUT_PROFILE, "get_tax_year_position", {
      taxYear: "2025/26",
    });
    const r = e.result;
    expect(r.region).toBeNull();
    expect(r.income.payeSalaryGbp).toBeNull();
    expect(r.income.totalGbp).toBeNull();
    expect(r.income.selfEmployedProfitGbp).toBe(4000);
    expect(r.personalAllowance.effectiveGbp).toBeNull();
    expect(r.personalAllowance.position).toBeNull();
    expect(r.incomeTaxBands).toBeNull();
    expect(r.childBenefitCharge.chargePctAtThisIncome).toBeNull();
    expect(r.section24.financeCostsCarriedForwardGbp).toBeNull();
    expect(r.estimate).toBeNull();
    expect(e.missing[0]).toEqual(
      notSharedMissing(
        "profile",
        "region,income.payeSalaryGbp,income.totalGbp,personalAllowance,incomeTaxBands,childBenefitCharge.chargePctAtThisIncome,section24,estimate",
      ),
    );
    expect(e.missing.map((m) => m.field)).not.toContain("annualSalary");
    expect(JSON.stringify(e)).not.toContain("36000");
  });
});

describe("get_retirement_picture leaves workplace contributions out while the profile is not shared", () => {
  const birthYear = new Date().getUTCFullYear() - 40;
  const saver: BuildContextPackInput = {
    ...emptyUser,
    birthYear,
    accounts: [{ id: "pen", name: "Work pension", type: "Pension", balance: 50_000 }],
    retirementPlan: {
      retirementAge: 67,
      planToAge: 90,
      target: null,
      housingOverride: null,
      statePensionAge: 67,
      statePensionAnnualForecastGbp: 11_000,
      statePensionQualifyingYears: null,
      growthRates: { lower: 0.03, middle: 0.04, higher: 0.06 },
      inflationRate: 0.025,
      cashSavingsNominalRate: 0.02,
      realRentGrowthRate: 0,
      excludedAccountIds: [],
    },
  };
  // £40,000 salary, 5% from the employee and 3% from the employer: £3,200 a year goes in.
  const withPension: BuildContextPackInput = {
    ...saver,
    workplacePension: {
      annualSalary: 40_000,
      employeePercent: 5,
      employerPercent: 3,
      isSalarySacrifice: false,
      passEmployerNi: false,
    },
  };

  it("counts the contributions only when the profile is shared, and names the set otherwise", async () => {
    const on = await call(getRetirementPictureResult, withPension, ALL, "get_retirement_picture");
    const off = await call(
      getRetirementPictureResult,
      withPension,
      WITHOUT_PROFILE,
      "get_retirement_picture",
    );
    const none = await call(getRetirementPictureResult, saver, ALL, "get_retirement_picture");
    expect(off.missing).toContainEqual(
      notSharedMissing("profile", "workplacePensionContributions"),
    );
    expect(on.missing.map((m) => m.field)).not.toContain("workplacePensionContributions");
    // Not shared reads as no workplace pension saved, never the salary's contributions.
    expect(off.result.estimatedYearlyIncomeGbp).toEqual(none.result.estimatedYearlyIncomeGbp);
    expect(on.result.estimatedYearlyIncomeGbp?.middle).toBeGreaterThan(
      none.result.estimatedYearlyIncomeGbp?.middle ?? Number.POSITIVE_INFINITY,
    );
  });

  it("names no set the plan does not read, and no contributions that are not saved", async () => {
    const all = await call(getRetirementPictureResult, saver, ALL, "get_retirement_picture");
    const unread = AI_DATA_SETS.filter(
      (set) => set !== "workLog" && set !== "selfAssessment" && set !== "savingsGoals",
    );
    const e = await call(getRetirementPictureResult, saver, unread, "get_retirement_picture");
    expect(e.missing).toEqual(all.missing);
    const off = await call(
      getRetirementPictureResult,
      saver,
      WITHOUT_PROFILE,
      "get_retirement_picture",
    );
    expect(off.missing.map((m) => m.field)).not.toContain("workplacePensionContributions");
  });
});

describe("what the tax answer says while the profile is not shared", () => {
  it("asks for the set and about Child Benefit only, and assumes no region", async () => {
    const rent = {
      id: "r1",
      type: "income" as const,
      source: "rental" as const,
      category: "rental_income",
      name: "Flat",
      amount: 500,
      frequency: "monthly" as const,
      date: "2025-04-01",
      endDate: null,
      notes: null,
    };
    // The same records and no tax region saved: only the sharing differs.
    const data: BuildContextPackInput = { ...emptyUser, taxRecords: [rent] };
    const year = { taxYear: "2025/26" };
    const on = await call(getTaxYearPositionResult, data, ALL, "get_tax_year_position", year);
    const off = await call(
      getTaxYearPositionResult,
      data,
      WITHOUT_PROFILE,
      "get_tax_year_position",
      year,
    );
    expect(on.result.regionAssumed).toBe(true);
    expect(on.assumptions.map((a) => a.field)).toContain("region");
    // Saying "no region is saved" would be a claim about a set nobody let us read.
    expect(off.result.regionAssumed).toBe(false);
    expect(off.assumptions.map((a) => a.field)).not.toContain("region");
    expect(off.missing).toHaveLength(2);
    expect(off.missing[0]?.askUser).toBe(notSharedMissing("profile", "region").askUser);
    expect(off.missing[1]?.field).toBe("childBenefit");
    expect(off.provenance).toMatchObject({ income: "tax_records", estimate: "not_shared" });
    // The notes on how the figures are worked out are the same either way.
    expect(off.result.notes).toEqual(on.result.notes);
  });
});
