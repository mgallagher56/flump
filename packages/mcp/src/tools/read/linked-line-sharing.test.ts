import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { profileFactsFromProfile } from "@flump/finance-engine";
import type { BuildContextPackInput } from "@flump/finance-engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { budgetLinkDataSets, notSharedMissing } from "../../data-access.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { getBudgetSummaryResult } from "./getBudgetSummary.js";
import { getDebtOverviewResult } from "./getDebtOverview.js";
import { getFinancialSnapshotResult } from "./getFinancialSnapshot.js";
import { getRetirementPictureResult } from "./getRetirementPicture.js";
import { listAccountsResult } from "./listAccounts.js";

// Every answer carries the time it was made. The tests below look for hidden figures such as 519 in
// the whole answer, so the time is fixed at one that holds none of them.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T12:00:00.000Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

/**
 * AI data access, fail closed: a budget line linked to the housing payment, a savings account or a
 * debt reads its figure from another data set. While that set is off the figure goes, with every
 * total and category that counts it, and missing[] names the set.
 *
 * A month, by hand: income 2,000. Essentials: food 300, rent 911 (saved in the profile), card 77
 * (the card's saved payment) = 1,288. Not essential: gym 40. Savings: ISA 153 (the account's saved
 * monthly saving). Left over: 2,000 - 1,288 - 40 - 153 = 519.
 */
const line = (id: string, category: string, amount: number, more: object = {}) => ({
  id,
  category,
  name: id,
  amount,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...more,
});

const LINKED: BuildContextPackInput = {
  ...emptyUser,
  profileFacts: {
    ...profileFactsFromProfile(null),
    housingStatus: "renting",
    monthlyHousingCost: 911,
  },
  accounts: [
    {
      id: "isa",
      name: "ISA",
      type: "Investment",
      balance: 5000,
      monthlyContribution: 153,
    },
    { id: "card", name: "Card", type: "Credit Card", balance: -1000, monthlyContribution: 77 },
  ],
  budgetEntries: [
    line("pay", "income", 2000, { isIncome: true }),
    line("food", "expenses", 300),
    line("gym", "expenses", 40, { isEssential: false }),
    line("isa-line", "savings", 0, {
      isEssential: false,
      linkKind: "savings",
      linkAccountId: "isa",
    }),
    line("card-line", "debt", 0, { linkKind: "debt", linkAccountId: "card" }),
  ],
};

const without = (...off: Array<AiDataSet>) => AI_DATA_SETS.filter((set) => !off.includes(set));

async function call<T extends Parameters<typeof callResult>[0]>(
  schema: T,
  dataSets: ReadonlyArray<AiDataSet>,
  tool: string,
  args: { responseFormat?: string } = {},
  data: BuildContextPackInput = LINKED,
) {
  const h = await connectTestClient(data, { dataAccess: { dataSets, showPersonalDetails: true } });
  try {
    return await callResult(schema, h, tool, args);
  } finally {
    await h.close();
  }
}

const summary = (dataSets: ReadonlyArray<AiDataSet>, data?: BuildContextPackInput) =>
  call(
    getBudgetSummaryResult,
    dataSets,
    "get_budget_summary",
    { responseFormat: "detailed" },
    data,
  );

const snapshot = (dataSets: ReadonlyArray<AiDataSet>, data?: BuildContextPackInput) =>
  call(getFinancialSnapshotResult, dataSets, "get_financial_snapshot", {}, data);

// The answer carries the time it was made: a real clock can spell a hidden figure (05:30:35.153Z).
beforeEach(() => vi.useFakeTimers({ now: new Date("2026-11-15T12:00:00.000Z"), toFake: ["Date"] }));
afterEach(() => vi.useRealTimers());

describe("budgetLinkDataSets", () => {
  it("names the set each kind of link reads, and nothing for a typed line", () => {
    expect(budgetLinkDataSets(undefined, null)).toEqual([]);
    expect(budgetLinkDataSets(null, null)).toEqual([]);
    expect(budgetLinkDataSets("take_home", null)).toEqual(["profile"]);
    expect(budgetLinkDataSets("savings", null)).toEqual(["accounts"]);
    expect(budgetLinkDataSets("debt", null)).toEqual(["debt"]);
    expect(budgetLinkDataSets("housing", { source: "accounts" })).toEqual(["accounts"]);
    expect(budgetLinkDataSets("housing", { source: "profile" })).toEqual(["profile"]);
  });

  it("needs both sets for a housing line whose source is not known", () => {
    expect(budgetLinkDataSets("housing", null)).toEqual(["accounts", "profile"]);
    expect(budgetLinkDataSets("housing", {})).toEqual(["accounts", "profile"]);
  });

  it("needs the debts too for a mortgage payment estimated from its rate", () => {
    const housing = { source: "accounts", paymentEstimated: true } as const;
    expect(budgetLinkDataSets("housing", housing)).toEqual(["accounts", "debt"]);
  });
});

describe("get_budget_summary leaves out linked lines whose set is off", () => {
  it("counts every line while every set is shared", async () => {
    const e = await summary(AI_DATA_SETS);
    expect(e.result).toMatchObject({
      monthlyIncomeGbp: 2000,
      essentialMonthlyGbp: 1288,
      discretionaryMonthlyGbp: 40,
      savingsMonthlyGbp: 153,
      monthlySurplusBeforeDebtGbp: 519,
      entryCount: 6,
    });
    expect(e.missing ?? []).toEqual([]);
  });

  it("leaves the rent out with the profile, and keeps the income the user typed", async () => {
    const e = await summary(without("profile"));
    expect(e.result).toMatchObject({
      monthlyIncomeGbp: 2000,
      essentialMonthlyGbp: null,
      discretionaryMonthlyGbp: 40,
      savingsMonthlyGbp: 153,
      monthlySurplusBeforeDebtGbp: null,
      entryCount: 5,
    });
    expect(e.result.categories.map((c) => c.category)).not.toContain("housing");
    expect(e.missing).toEqual([
      notSharedMissing("profile", "essentialMonthlyGbp,categories,monthlySurplusBeforeDebtGbp"),
    ]);
    // Neither the rent nor a total it could be worked out from.
    expect(JSON.stringify(e)).not.toMatch(/911|1288|519/);
  });

  it("leaves the savings line out with the accounts", async () => {
    const e = await summary(without("accounts"));
    expect(e.result).toMatchObject({
      essentialMonthlyGbp: 1288,
      savingsMonthlyGbp: null,
      monthlySurplusBeforeDebtGbp: null,
    });
    expect(e.missing).toEqual([
      notSharedMissing("accounts", "savingsMonthlyGbp,categories,monthlySurplusBeforeDebtGbp"),
    ]);
    expect(JSON.stringify(e)).not.toMatch(/153|519/);
  });

  it("leaves the card payment out with the debts", async () => {
    const e = await summary(without("debt"));
    expect(e.result).toMatchObject({
      essentialMonthlyGbp: null,
      savingsMonthlyGbp: 153,
      monthlySurplusBeforeDebtGbp: null,
    });
    expect(e.missing).toEqual([
      notSharedMissing("debt", "essentialMonthlyGbp,categories,monthlySurplusBeforeDebtGbp"),
    ]);
    expect(JSON.stringify(e)).not.toMatch(/\b77\b|1288|519/);
  });

  it("drops a whole category when one of its lines is left out, never a part total", async () => {
    // A typed £25 line beside the linked card payment, in the same category: 25 alone would read
    // as all the debt spending.
    const data = {
      ...LINKED,
      budgetEntries: [...(LINKED.budgetEntries ?? []), line("loan", "debt", 25)],
    };
    const e = await summary(without("debt"), data);
    expect(e.result.categories.map((c) => c.category)).not.toContain("debt");
    // The typed line itself is budget data, so it stays in the entries.
    expect(e.result.entries?.map((x) => x.monthlyGbp)).toContain(25);
  });

  it("drops a saved rent offered for the budget with the profile", async () => {
    // A housing entry of the user's own: the saved £911 is only offered.
    const data = {
      ...LINKED,
      budgetEntries: [...(LINKED.budgetEntries ?? []), line("home", "housing", 800)],
    };
    const on = await summary(AI_DATA_SETS, data);
    expect(on.result.savedFiguresNotInBudget.map((f) => f.monthlyGbp)).toEqual([911]);
    const off = await summary(without("profile"), data);
    expect(off.result.savedFiguresNotInBudget).toEqual([]);
    // 300 + 800 + 77 = 1,177: the budget's own figures stay.
    expect(off.result.essentialMonthlyGbp).toBe(1177);
    expect(JSON.stringify(off)).not.toContain("911");
  });
});

/** A home mortgage of 90,000 at 5.3% over 240 months. By the formula: 608.98 a month. */
const withMortgage = (more: object = {}): BuildContextPackInput => ({
  ...LINKED,
  profileFacts: { ...profileFactsFromProfile(null), housingStatus: "mortgage" },
  accounts: [
    ...(LINKED.accounts ?? []),
    {
      id: "home",
      name: "Mortgage",
      type: "Mortgage",
      balance: -90_000,
      interestRate: 5.3,
      termMonths: 240,
      ...more,
    },
  ],
});

const housing = (e: Awaited<ReturnType<typeof summary>>) =>
  e.result.entries?.find((entry) => entry.category === "housing")?.monthlyGbp;

describe("get_budget_summary with a mortgage payment", () => {
  it("leaves out a payment estimated from the rate while debts are off", async () => {
    // With the balance and term, 608.98 can be solved for the 5.3% that list_accounts hides.
    expect(housing(await summary(AI_DATA_SETS, withMortgage()))).toBeCloseTo(608.98, 1);
    const off = await summary(without("debt"), withMortgage());
    expect(housing(off)).toBeUndefined();
    expect(off.result.essentialMonthlyGbp).toBeNull();
  });

  it("keeps a saved payment, which belongs to the accounts", async () => {
    const saved = withMortgage({ monthlyContribution: 640 });
    expect(housing(await summary(without("debt"), saved))).toBe(640);
  });

  it("names, for each set that is off, only the totals it would bring back", async () => {
    const e = await summary(without("profile", "accounts"));
    expect(e.missing).toEqual([
      notSharedMissing("accounts", "savingsMonthlyGbp,categories,monthlySurplusBeforeDebtGbp"),
      notSharedMissing("profile", "essentialMonthlyGbp,categories,monthlySurplusBeforeDebtGbp"),
    ]);
    expect(e.result.notes[0]).toContain("A total or category that counts a figure not shared");
  });
});

describe("get_financial_snapshot leaves out budget figures that count a set that is off", () => {
  it("gives every figure while every set is shared", async () => {
    // Essentials 1,288; the ISA's 5,000 / 1,288 = 3.88, so 3.9 months.
    expect((await snapshot(AI_DATA_SETS)).result).toMatchObject({
      monthlyIncomeGbp: 2000,
      monthlyEssentialSpendGbp: 1288,
      monthlySurplusAfterStoredMinimumsGbp: 519,
      emergencyRunwayMonths: 3.9,
    });
  });

  it("nulls essentials, left over and breathing room while the rent's set is off", async () => {
    const e = await snapshot(without("profile"));
    expect(e.result).toMatchObject({
      monthlyIncomeGbp: 2000,
      monthlyEssentialSpendGbp: null,
      monthlySurplusAfterStoredMinimumsGbp: null,
      emergencyRunwayMonths: null,
    });
    expect(e.missing).toContainEqual(
      notSharedMissing(
        "profile",
        "monthlyEssentialSpendGbp,monthlySurplusAfterStoredMinimumsGbp,emergencyRunwayMonths",
      ),
    );
    expect(e.provenance).toMatchObject({
      monthlyIncomeGbp: "budget_entries",
      monthlyEssentialSpendGbp: "not_shared",
      monthlySurplusAfterStoredMinimumsGbp: "not_shared",
      emergencyRunwayMonths: "not_shared",
    });
  });

  it("nulls the figures that count saved debt minimums while debts are off, with no linked line", async () => {
    const data = {
      ...LINKED,
      budgetEntries: (LINKED.budgetEntries ?? []).filter((e) => e.id !== "card-line"),
    };
    const e = await snapshot(without("debt"), data);
    // Left over counts no minimum: 2,000 - 300 - 911 - 40 - 153 = 596.
    expect(e.result).toMatchObject({
      monthlyEssentialSpendGbp: null,
      monthlySurplusAfterStoredMinimumsGbp: 596,
      emergencyRunwayMonths: null,
    });
    // Named once, and no set the user has shared is named with it.
    expect(e.missing).toEqual([
      notSharedMissing("debt", "monthlyEssentialSpendGbp,emergencyRunwayMonths"),
    ]);
    // With no debt there is no minimum to hide: 300 + 911 = 1,211.
    const noDebt = { ...data, accounts: (LINKED.accounts ?? []).filter((a) => a.id === "isa") };
    expect((await snapshot(without("debt"), noDebt)).result.monthlyEssentialSpendGbp).toBe(1211);
  });
  it("keeps the income when a hidden debt line is not set, as get_budget_summary does", async () => {
    // The card has no saved payment, so its line is Not set: that says nothing about income.
    const data = {
      ...LINKED,
      accounts: (LINKED.accounts ?? []).map((a) =>
        a.id === "card" ? { ...a, monthlyContribution: null } : a,
      ),
    };
    const sets = without("debt");
    expect((await snapshot(sets, data)).result.monthlyIncomeGbp).toBe(2000);
    expect((await summary(sets, data)).result.monthlyIncomeGbp).toBe(2000);
  });
});

const incomeFrom = (missing: ReadonlyArray<{ field: string }>) =>
  missing.flatMap((m) => (m.field.includes("monthlyIncomeGbp") ? [m.field] : []));

describe("with more than one thing left out", () => {
  // No typed income: the budget's income is the saved take-home pay of 2,000.
  const takeHome: BuildContextPackInput = {
    ...LINKED,
    profileFacts: {
      ...profileFactsFromProfile(null),
      monthlyTakeHome: 2000,
      housingStatus: "renting",
      monthlyHousingCost: 911,
    },
    budgetEntries: (LINKED.budgetEntries ?? []).filter((e) => e.id !== "pay"),
  };

  it("names income under the profile only, not under the other set that is off", async () => {
    const off = without("profile", "accounts");
    const budget = await summary(off, takeHome);
    expect(budget.result.monthlyIncomeGbp).toBeNull();
    expect(incomeFrom(budget.missing)).toEqual([
      "monthlyIncomeGbp,essentialMonthlyGbp,categories,monthlySurplusBeforeDebtGbp",
    ]);
    // The snapshot is offered only with the accounts on, so the other set here is the debts.
    const now = await snapshot(without("profile", "debt"), takeHome);
    expect(now.result.monthlyIncomeGbp).toBeNull();
    expect(incomeFrom(now.missing)).toHaveLength(1);
  });

  it("still adds up the spending it can show when a rent line is not set", async () => {
    // The rent has no saved payment and the card line's set is off: gym 40 and ISA 153 still show.
    const e = await summary(without("debt"), {
      ...LINKED,
      profileFacts: { ...profileFactsFromProfile(null), housingStatus: "renting" },
      budgetEntries: [
        ...(LINKED.budgetEntries ?? []),
        line("rent-line", "housing", 0, { linkKind: "housing" }),
      ],
    });
    expect(e.result).toMatchObject({
      essentialMonthlyGbp: null,
      discretionaryMonthlyGbp: 40,
      savingsMonthlyGbp: 153,
      monthlyIncomeGbp: null,
    });
    expect(e.missing.map((m) => m.field)).toEqual([
      "monthlyHousingCost",
      "essentialMonthlyGbp,categories,monthlySurplusBeforeDebtGbp",
    ]);
  });
});

describe("list_accounts leaves out what borrowing costs while debts are off", () => {
  const ACCOUNTS: BuildContextPackInput = {
    ...emptyUser,
    accounts: [
      { id: "cur", name: "Current", type: "Current", balance: 100, interestRate: 39.9 },
      { id: "sav", name: "Saver", type: "Saving", balance: 500, interestRate: 4.1 },
      { id: "card", name: "Card", type: "Credit Card", balance: -1000, interestRate: 19.9 },
      { id: "loan", name: "Loan", type: "Loan", balance: -300 },
      {
        id: "home",
        name: "Mortgage",
        type: "Mortgage",
        balance: -90_000,
        interestRate: 5.3,
        termMonths: 240,
      },
    ],
  };
  const list = (dataSets: ReadonlyArray<AiDataSet>) =>
    call(listAccountsResult, dataSets, "list_accounts", {}, ACCOUNTS);
  const rates = (e: Awaited<ReturnType<typeof list>>) =>
    e.result.accounts.map((a) => a.interestRatePct);

  it("gives every saved rate while debts are shared", async () => {
    expect(rates(await list(AI_DATA_SETS))).toEqual([39.9, 4.1, 19.9, null, 5.3]);
  });

  it("keeps balances, savings rates and the mortgage term, and names the set once", async () => {
    const e = await list(without("debt"));
    expect(rates(e)).toEqual([null, 4.1, null, null, null]);
    expect(e.result.accounts.map((a) => a.balanceGbp)).toEqual([100, 500, 1000, 300, 90_000]);
    expect(e.result.accounts.map((a) => a.aprStatus)).not.toContain("known");
    expect(e.result.accounts.map((a) => a.aprStatus)).not.toContain("unknown");
    expect(e.result.accounts[4]?.termMonths).toBe(240);
    // No question about the loan's missing APR either.
    expect(e.missing).toEqual([notSharedMissing("debt", "accounts.interestRatePct")]);
  });
});

const PLAN_ONLY: Pick<BuildContextPackInput, "birthYear" | "retirementPlan"> = {
  birthYear: 1970,
  retirementPlan: {
    retirementAge: 65,
    planToAge: 85,
    target: { kind: "budget", lineSettings: [] },
    realRentGrowthRate: 0,
  },
};
const plan = (more?: object) => ({ ...withMortgage(more), ...PLAN_ONLY });

describe("get_retirement_picture leaves out housing and a budget target whose sets are off", () => {
  // Rent 911 x 12 = 10,932 a year. Target from the budget, housing aside: food 300 + gym 40 +
  // card 77 = 417 x 12 = 5,004, plus the rent = 15,936.
  const PLAN: BuildContextPackInput = { ...LINKED, ...PLAN_ONLY };
  const picture = (dataSets: ReadonlyArray<AiDataSet>, data = PLAN) =>
    call(getRetirementPictureResult, dataSets, "get_retirement_picture", {}, data);

  it("gives both while every set is shared", async () => {
    const { result } = await picture(AI_DATA_SETS);
    expect(result.housingAverageAnnualGbp).toBe(10_932);
    expect(result.targetYearlyIncomeGbp).toBe(15_936);
    expect(result.differenceYearlyGbp).not.toBeNull();
  });

  it.each([
    { off: "profile", field: "housingKind,housingAverageAnnualGbp,targetYearlyIncomeGbp" },
    { off: "budget", field: "targetYearlyIncomeGbp" },
    { off: "debt", field: "targetYearlyIncomeGbp" },
  ] as const)("leaves the target and every difference out without $off", async ({ off, field }) => {
    const e = await picture(without(off));
    expect(e.result).toMatchObject({
      targetYearlyIncomeGbp: null,
      differenceYearlyGbp: null,
      differenceBeforeStatePensionAgeGbp: null,
      differenceFromStatePensionAgeGbp: null,
      differenceYearlyAfterTaxGbp: null,
      differenceBeforeStatePensionAgeAfterTaxGbp: null,
      differenceFromStatePensionAgeAfterTaxGbp: null,
      housingAverageAnnualGbp: off === "profile" ? null : 10_932,
    });
    expect(e.result.estimatedYearlyIncomeGbp).not.toBeNull();
    expect(e.missing).toContainEqual(notSharedMissing(off, field));
    expect(e.missing?.map((m) => m.field)).not.toContain("targetYearlyGbp");
    expect(JSON.stringify(e)).not.toContain("15936");
  });

  it("keeps a typed target and the plan's own housing choice, which are the plan's data", async () => {
    const typed: BuildContextPackInput = {
      ...PLAN,
      retirementPlan: {
        ...PLAN.retirementPlan,
        target: { kind: "typed", yearlyAmount: 20_000 },
        housingOverride: { kind: "own-outright" },
      },
    };
    const { result } = await picture(["retirement"], typed);
    expect(result.targetYearlyIncomeGbp).toBe(20_000);
    expect(result.housingKind).toBe("own-outright");
  });

  it("needs the accounts too for a mortgage, and the debts when its rate is read", async () => {
    const saved = plan({ monthlyContribution: 640 });
    expect((await picture(AI_DATA_SETS, saved)).result.housingKind).not.toBeNull();
    expect((await picture(without("debt"), saved)).result.housingKind).not.toBeNull();
    const noAccounts = (await picture(without("accounts"), saved)).result;
    expect(noAccounts.housingKind).toBeNull();
    expect(noAccounts.housingAverageAnnualGbp).toBeNull();
    expect(noAccounts.targetYearlyIncomeGbp).toBeNull();

    const estimated = plan();
    expect((await picture(AI_DATA_SETS, estimated)).result.housingAverageAnnualGbp).not.toBeNull();
    const noDebt = (await picture(without("debt"), estimated)).result;
    expect(noDebt.housingAverageAnnualGbp).toBeNull();
    // With no rate saved there is none to give away: the cost saved in the profile is used.
    const typedCost: BuildContextPackInput = {
      ...PLAN,
      profileFacts: {
        ...profileFactsFromProfile(null),
        housingStatus: "mortgage",
        monthlyHousingCost: 800,
      },
    };
    expect((await picture(without("debt"), typedCost)).result.housingAverageAnnualGbp).toBe(9600);
    // A term worked out from the payment and the rate gives the rate away too.
    const noTerm = plan({ monthlyContribution: 640, termMonths: null });
    expect((await picture(without("debt"), noTerm)).result.housingKind).toBeNull();
  });

  it("keeps the target when the only debt line is not set, since it is not counted", async () => {
    const data: BuildContextPackInput = {
      ...PLAN,
      accounts: (LINKED.accounts ?? []).map((a) =>
        a.id === "card" ? { ...a, monthlyContribution: null } : a,
      ),
    };
    // Food 300 + gym 40 = 340 x 12 = 4,080, plus the rent 10,932 = 15,012.
    expect((await picture(without("debt"), data)).result.targetYearlyIncomeGbp).toBe(15_012);
  });
});

describe("balances stay behind the accounts (owner, 22 Dec 2026)", () => {
  // The card's payment is saved; the loan's is estimated from its balance: 2.5% of 3,480 is 87.
  const DEBTS: BuildContextPackInput = {
    ...emptyUser,
    accounts: [
      {
        id: "card",
        name: "Card",
        type: "Credit Card",
        balance: -1234,
        monthlyContribution: 77,
        interestRate: 19.9,
      },
      { id: "loan", name: "Loan", type: "Loan", balance: -3480, interestRate: 7.5 },
      { id: "cur", name: "Current", type: "Current", balance: -456 },
      { id: "home", name: "Mortgage", type: "Mortgage", balance: -90_123 },
      { id: "sl", name: "Student", type: "Student Loan", balance: -20_321 },
    ],
  };
  const debts = (dataSets: ReadonlyArray<AiDataSet>, data = DEBTS) =>
    call(getDebtOverviewResult, dataSets, "get_debt_overview", {}, data);

  it("get_debt_overview gives every figure while the accounts are shared", async () => {
    const { result } = await debts(["debt", "accounts"]);
    expect(result.debts.map((d) => [d.balanceGbp, d.minimumPaymentGbp])).toEqual([
      [1234, 77],
      [3480, 87],
    ]);
    expect(result).toMatchObject({
      // 1,234 + 3,480 + the 456 overdraft.
      totalConsumerDebtGbp: 5170,
      overdrawnGbp: 456,
      mortgageGbp: 90_123,
      studentLoanGbp: 20_321,
    });
    expect(result.weightedAprPct).not.toBeNull();
    expect(result.debtFreeDateOnMinimums).not.toBeNull();
  });

  it("get_debt_overview keeps rates and saved payments, and nothing worked out from a balance", async () => {
    const e = await debts(without("accounts"));
    expect(e.result.debts.map((d) => [d.aprPct, d.minimumPaymentGbp, d.balanceGbp])).toEqual([
      [19.9, 77, null],
      [7.5, null, null],
    ]);
    expect(e.result).toMatchObject({
      totalConsumerDebtGbp: null,
      overdrawnGbp: null,
      totalMinimumPaymentsGbp: null,
      debtFreeDateOnMinimums: null,
      weightedAprPct: null,
      mortgageGbp: null,
      studentLoanGbp: null,
    });
    expect(e.missing?.[0]?.why).toContain("Accounts and net worth");
    expect(JSON.stringify(e)).not.toMatch(/1234|3480|5170|\b456\b|90123|20321|\b87\b/);
  });

  it("get_debt_overview keeps the total of minimum payments when all of them are saved", async () => {
    const saved = { ...DEBTS, accounts: (DEBTS.accounts ?? []).filter((a) => a.id !== "loan") };
    expect((await debts(without("accounts"), saved)).result.totalMinimumPaymentsGbp).toBe(77);
  });

  it("get_debt_overview keeps only the id of a paid-off-by month", async () => {
    const h = await connectTestClient(
      {
        ...DEBTS,
        savingsGoals: [
          {
            id: "g1",
            accountId: "card",
            targetAmount: null,
            targetDate: "2030-06-01",
            label: null,
            updatedAt: "2026-12-01T00:00:00.000Z",
          },
        ],
      },
      { dataAccess: { dataSets: without("accounts"), showPersonalDetails: true } },
    );
    try {
      const e = await callResult(getDebtOverviewResult, h, "get_debt_overview", {});
      expect(e.result.payoffGoals).toHaveLength(1);
      expect(e.result.payoffGoals[0]).toMatchObject({
        id: expect.stringMatching(/^goal_/),
        targetMonth: null,
        status: null,
        monthlyNeededGbp: null,
        lines: [],
      });
      expect(JSON.stringify(e)).not.toContain("2030");
    } finally {
      await h.close();
    }
  });

  it("get_retirement_picture leaves out the pot, its history and every estimate from it", async () => {
    const data: BuildContextPackInput = {
      ...LINKED,
      ...PLAN_ONLY,
      retirementPlan: {
        ...PLAN_ONLY.retirementPlan,
        target: { kind: "typed", yearlyAmount: 20_000 },
        statePensionAge: 67,
        statePensionAnnualForecastGbp: 11_000,
      },
      accountDetails: [{ accountId: "isa", month: 11, year: 2026, value: 4321 }],
    };
    const picture = (dataSets: ReadonlyArray<AiDataSet>) =>
      call(getRetirementPictureResult, dataSets, "get_retirement_picture", {}, data);
    const on = (await picture(AI_DATA_SETS)).result;
    expect(on.currentCountedPotGbp).toBeGreaterThan(0);
    expect(on.monthlySeries.length).toBeGreaterThan(0);
    expect(on.projectedPotAtRetirementGbp).not.toBeNull();

    const e = await picture(without("accounts"));
    // Only the plan's own choices, the State Pension and the rent from the profile are left.
    const { assumptions: _a, notes: _n, ...figures } = e.result;
    const shown = Object.entries(figures).flatMap(([key, value]) => (value === null ? [] : [key]));
    expect(new Set(shown)).toEqual(
      new Set([
        "currentAge",
        "retirementAge",
        "planToAge",
        "pensionAccessAge",
        "monthlySeries",
        "targetYearlyIncomeGbp",
        "finalSalaryPensions",
        "statePensionIncluded",
        "statePensionAnnualGbp",
        "statePensionAge",
        "housingKind",
        "housingAverageAnnualGbp",
      ]),
    );
    expect(e.result.monthlySeries).toEqual([]);
    expect(e.missing).toContainEqual(
      notSharedMissing("accounts", "currentCountedPotGbp,monthlySeries,estimatedYearlyIncomeGbp"),
    );
  });
});
