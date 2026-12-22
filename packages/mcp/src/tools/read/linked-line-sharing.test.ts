import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { profileFactsFromProfile } from "@flump/finance-engine";
import type { BuildContextPackInput } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { budgetLinkDataSets, notSharedMissing } from "../../data-access.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { getBudgetSummaryResult } from "./getBudgetSummary.js";
import { getFinancialSnapshotResult } from "./getFinancialSnapshot.js";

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
    expect(e.missing).toContainEqual(
      notSharedMissing("debt", "monthlyEssentialSpendGbp,emergencyRunwayMonths"),
    );
    // With no debt there is no minimum to hide: 300 + 911 = 1,211.
    const noDebt = { ...data, accounts: (LINKED.accounts ?? []).filter((a) => a.id === "isa") };
    expect((await snapshot(without("debt"), noDebt)).result.monthlyEssentialSpendGbp).toBe(1211);
  });
});
