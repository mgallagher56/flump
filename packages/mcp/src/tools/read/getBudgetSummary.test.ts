import { profileFactsFromProfile } from "@flump/finance-engine";
import type { BuildContextPackInput } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { callResult } from "../../testing/call-result.js";
import type { ResultEnvelope } from "../../testing/call-result.js";
import { connectTestClient } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { getBudgetSummaryResult } from "./getBudgetSummary.js";

type Env = ResultEnvelope<typeof getBudgetSummaryResult>;

const summaryOf = async (data: BuildContextPackInput, args: Record<string, unknown> = {}) => {
  const h = await connectTestClient(data);
  try {
    return await callResult(getBudgetSummaryResult, h, "get_budget_summary", args);
  } finally {
    await h.close();
  }
};
const fields = (e: Env) => e.missing.map((m) => m.field);

const entry = (over: Record<string, unknown>) => ({
  id: "e",
  category: "bills",
  name: "Entry",
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});

describe("get_budget_summary", () => {
  it("lists categories by monthly amount, largest first, labelled in entry order", async () => {
    // Anonymised. In entry order "jane's nursery" is the first custom category and "Kids clubs"
    // the second. "Jane's nursery" is the same name, so it shares label 1 and its rows merge:
    // 60 + 50 = 110, above Kids clubs at 100.
    const e = await summaryOf({
      ...emptyUser,
      budgetEntries: [
        entry({ id: "a", category: "jane's nursery", amount: 60 }),
        entry({ id: "b", category: "Kids clubs", amount: 100 }),
        entry({ id: "c", category: "Jane's nursery", amount: 50 }),
      ],
    });
    expect(e.result.categories).toEqual([
      { category: "Custom category 1", monthlyGbp: 110, essential: true },
      { category: "Custom category 2", monthlyGbp: 100, essential: true },
    ]);
  });

  it("keeps different categories as separate rows", async () => {
    const e = await summaryOf({
      ...emptyUser,
      budgetEntries: [
        entry({ id: "a", category: "bills", amount: 80 }),
        entry({ id: "b", category: "living", amount: 20, isEssential: false }),
      ],
    });
    expect(e.result.categories).toEqual([
      { category: "bills", monthlyGbp: 80, essential: true },
      { category: "living", monthlyGbp: 20, essential: false },
    ]);
  });

  it("asks for nothing with income and spending entries, and lists entries only when detailed", async () => {
    const data = {
      ...emptyUser,
      budgetEntries: [
        entry({ id: "pay", category: "income", name: "Pay", amount: 2000, isIncome: true }),
        entry({ id: "food", category: "expenses", name: "Food", amount: 300 }),
      ],
    };
    const concise = await summaryOf(data);
    expect(concise.missing).toEqual([]);
    expect(concise.result.monthlyIncomeGbp).toBe(2000);
    expect("entries" in concise.result).toBe(false);
    expect(concise.provenance).toMatchObject({ totals: "budget_entries" });
    const detailed = await summaryOf(data, { responseFormat: "detailed" });
    expect(detailed.result.entries).toHaveLength(2);
  });

  it("with no budget asks for budget entries and for income", async () => {
    const e = await summaryOf(emptyUser);
    expect(fields(e)).toEqual(["budgetEntries", "monthlyIncome"]);
    expect(e.missing[0]?.why.length).toBeGreaterThan(0);
  });

  it("a linked take-home line with no salary asks for the salary, not for income", async () => {
    const e = await summaryOf({
      ...emptyUser,
      profileFacts: profileFactsFromProfile(null),
      budgetEntries: [
        entry({
          id: "pay",
          category: "income",
          name: "Pay",
          isIncome: true,
          linkKind: "take_home",
        }),
        entry({ id: "food", category: "expenses", name: "Food", amount: 300 }),
      ],
    });
    expect(e.result.monthlyIncomeGbp).toBeNull();
    expect(fields(e)).toEqual(["salary"]);
  });

  it("names a saved mortgage payment the budget leaves out, as an estimate in whole pounds", async () => {
    const e = await summaryOf({
      ...emptyUser,
      profileFacts: { ...profileFactsFromProfile(null), housingStatus: "mortgage" },
      accounts: [
        {
          id: "m",
          name: "Mortgage",
          type: "Mortgage",
          balance: 200_000,
          interestRate: 4,
          termMonths: 240,
        },
      ],
      budgetEntries: [entry({ id: "hi", category: "housing", name: "Home insurance", amount: 30 })],
    });
    // Repayment on £200,000 at 4% over 240 months: r = 0.04 / 12 = 0.0033333,
    // (1 + r)^240 = 2.2226, payment = 200,000 x r / (1 - 1 / 2.2226) = 666.67 / 0.55008 = 1,211.96.
    expect(e.result.savedFiguresNotInBudget).toEqual([
      { figure: "mortgage_payment", monthlyGbp: 1211.96, estimated: true },
    ]);
    // Shown to the pound with an en-GB thousands separator: £1,212, marked as an estimate.
    expect(e.result.notes[1]).toContain("mortgage payment of about £1,212 a month");
  });

  it("names a saved rent the budget leaves out, in whole pounds and not as an estimate", async () => {
    const e = await summaryOf({
      ...emptyUser,
      profileFacts: {
        ...profileFactsFromProfile(null),
        housingStatus: "renting",
        monthlyHousingCost: 950.6,
      },
      budgetEntries: [entry({ id: "hi", category: "housing", name: "Contents cover", amount: 10 })],
    });
    expect(e.result.savedFiguresNotInBudget).toEqual([
      { figure: "rent", monthlyGbp: 950.6, estimated: false },
    ]);
    // £950.60 to the pound is £951.
    expect(e.result.notes[1]).toContain("rent of £951 a month");
  });
});

const budgetLine = (id: string, over: object = {}) => ({
  id,
  category: "expenses",
  name: id,
  amount: 100,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});

const aboutOthers = (notes: Array<string>) => notes.filter((n) => /list_budget_entries/.test(n));

const summaryForLines = async (budgetEntries: Array<ReturnType<typeof budgetLine>>) => {
  const h = await connectTestClient({ ...emptyUser, budgetEntries });
  try {
    return await callResult(getBudgetSummaryResult, h, "get_budget_summary");
  } finally {
    await h.close();
  }
};

const whyMissing = async (entries: Array<ReturnType<typeof budgetLine>>) =>
  (await summaryForLines(entries)).missing.find((m) => m.field === "budgetEntries")?.why;

describe("get_budget_summary with entries of other months", () => {
  // Ended long ago, so in no month these tests can run in.
  const ended = { endMonth: "2020-01" };

  it("counts them in words, and says nothing when there are none", async () => {
    const none = await summaryForLines([budgetLine("now")]);
    expect(aboutOthers(none.result.notes)).toEqual([]);
    expect(none.result.notes).toHaveLength(1);
    const one = await summaryForLines([budgetLine("now"), budgetLine("old", ended)]);
    expect(one.result.essentialMonthlyGbp).toBe(100);
    expect(aboutOthers(one.result.notes)[0]).toMatch(
      /^1 budget entry is .*: it has not started yet or has ended\./,
    );
    const two = await summaryForLines([
      budgetLine("now"),
      budgetLine("old", ended),
      budgetLine("older", ended),
    ]);
    expect(aboutOthers(two.result.notes)[0]).toMatch(
      /^2 budget entries are .*: they have not started yet or have ended\./,
    );
  });

  it("tells a budget with nothing this month from one with nothing in it", async () => {
    expect(await whyMissing([])).toMatch(/No budget entries are recorded/);
    expect(await whyMissing([budgetLine("old", ended)])).toMatch(/counts this month/);
    expect(await whyMissing([budgetLine("now")])).toBeUndefined();
  });
});
