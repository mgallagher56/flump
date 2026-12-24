import { profileFactsFromProfile } from "@flump/finance-engine";
import type { BuildContextPackInput } from "@flump/finance-engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { notSharedMissing } from "../../data-access.js";
import { callResult } from "../../testing/call-result.js";
import type { ResultEnvelope } from "../../testing/call-result.js";
import { connectTestClient } from "../../testing/client.js";
import { emptyUser, mixedAccountsWithHistory } from "../../testing/personas.js";
import { getFinancialSnapshotResult } from "./getFinancialSnapshot.js";

type Env = ResultEnvelope<typeof getFinancialSnapshotResult>;

const snapshotOf = async (data: BuildContextPackInput, args: Record<string, unknown> = {}) => {
  const h = await connectTestClient(data);
  try {
    return await callResult(getFinancialSnapshotResult, h, "get_financial_snapshot", args);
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

describe("get_financial_snapshot: current figures", () => {
  it("names where each figure comes from when the budget has income and essentials", async () => {
    const e = await snapshotOf(mixedAccountsWithHistory);
    expect(e.provenance).toMatchObject({
      netWorthGbp: "account_balances",
      debtCount: "account_balances",
      monthlyIncomeGbp: "budget_entries",
      monthlySurplusAfterStoredMinimumsGbp: "budget_entries",
      emergencyRunwayMonths: "account_balances_and_budget_entries",
    });
    expect(fields(e)).not.toContain("monthlyIncome");
    expect(fields(e)).not.toContain("monthlyEssentialSpendGbp");
    expect(fields(e)).not.toContain("accounts");
    for (const n of e.result.notes) {
      expect(n.length).toBeGreaterThan(0);
    }
  });

  it("counts only the debts with no saved minimum in the estimate it flags", async () => {
    // The loan stores a £200 minimum; the card stores none: 1 of the 2 debts is estimated.
    const e = await snapshotOf(mixedAccountsWithHistory);
    expect(e.assumptions).toHaveLength(1);
    expect(e.assumptions[0]?.reason).toContain("for 1 of the debts");
    const debts = e.missing.find((m) => m.field === "debts.minimumPayment");
    expect(debts?.why).toContain("for 1 of the debts");
    expect(debts?.askUser.length).toBeGreaterThan(0);
  });

  it("flags no estimate when every debt has a saved minimum", async () => {
    const e = await snapshotOf({
      ...mixedAccountsWithHistory,
      accounts: (mixedAccountsWithHistory.accounts ?? []).map((a) =>
        a.type === "Credit Card" ? { ...a, monthlyContribution: 75 } : a,
      ),
    });
    expect(e.assumptions).toEqual([]);
    expect(fields(e)).not.toContain("debts.minimumPayment");
  });

  it("with nothing recorded asks for accounts, income and essentials, and marks income unavailable", async () => {
    const e = await snapshotOf(emptyUser);
    expect(fields(e)).toEqual(["accounts", "monthlyIncome", "monthlyEssentialSpendGbp"]);
    const essentials = e.missing[2];
    expect(essentials?.why.length).toBeGreaterThan(0);
    expect(essentials?.askUser.length).toBeGreaterThan(0);
    expect(e.provenance).toMatchObject({
      monthlyIncomeGbp: "not_available",
      monthlySurplusAfterStoredMinimumsGbp: "not_available",
    });
    expect(e.provenance.emergencyRunwayMonths).toBeUndefined();
  });

  it("asks for income when the budget has spending but no income entry", async () => {
    const e = await snapshotOf({
      ...emptyUser,
      accounts: [{ id: "c", name: "Current", type: "Current", balance: 2000 }],
      budgetEntries: [entry({ id: "rent", category: "housing", name: "Rent", amount: 1000 })],
    });
    expect(e.result.monthlyIncomeGbp).toBeNull();
    // Essentials are known (rent 1,000), so breathing room is worked out and not asked for.
    expect(fields(e)).toEqual(["monthlyIncome"]);
  });

  it("a linked take-home line with no salary asks for the salary, not for income", async () => {
    const e = await snapshotOf({
      ...emptyUser,
      profileFacts: profileFactsFromProfile(null),
      accounts: [{ id: "c", name: "Current", type: "Current", balance: 2000 }],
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
    expect(fields(e)).toContain("salary");
    expect(fields(e)).not.toContain("monthlyIncome");
  });

  it("a linked housing line that is set does not stand in for a missing income entry", async () => {
    // Rent £950 saved, so the linked housing line is set; no income entry and no salary saved.
    const e = await snapshotOf({
      ...emptyUser,
      profileFacts: {
        ...profileFactsFromProfile(null),
        housingStatus: "renting",
        monthlyHousingCost: 950,
      },
      accounts: [{ id: "c", name: "Current", type: "Current", balance: 2000 }],
      budgetEntries: [
        entry({ id: "rent", category: "housing", name: "Rent", linkKind: "housing" }),
      ],
    });
    expect(e.result.monthlyIncomeGbp).toBeNull();
    expect(fields(e)).toEqual(["monthlyIncome"]);
  });

  it("asks for the essentials of someone who pays their family nothing", async () => {
    const e = await snapshotOf({
      ...emptyUser,
      profileFacts: {
        ...profileFactsFromProfile(null),
        housingStatus: "living_with_family",
        monthlyHousingCost: 0,
      },
      accounts: [{ id: "c", name: "Current", type: "Current", balance: 2000 }],
      budgetEntries: [
        entry({ id: "pay", category: "income", name: "Pay", isIncome: true, amount: 2000 }),
        entry({ id: "home", category: "housing", name: "Board", linkKind: "housing" }),
      ],
    });
    expect(fields(e)).toEqual(["monthlyEssentialSpendGbp"]);
  });

  it("a linked housing line with no saved payment asks for the payment, not for essentials or income", async () => {
    const e = await snapshotOf({
      ...emptyUser,
      profileFacts: { ...profileFactsFromProfile(null), housingStatus: "renting" },
      accounts: [{ id: "c", name: "Current", type: "Current", balance: 2000 }],
      budgetEntries: [
        entry({ id: "pay", category: "income", name: "Pay", isIncome: true, amount: 2000 }),
        entry({ id: "rent", category: "housing", name: "Rent", linkKind: "housing" }),
      ],
    });
    expect(e.result.emergencyRunwayMonths).toBeNull();
    expect(fields(e)).toEqual(["monthlyHousingCost"]);
  });
});

describe("get_financial_snapshot: a past month", () => {
  // The clock is pinned to 15 November 2026 (noon UTC, also 15 November in the UK), so the
  // current month is 2026-11.
  beforeEach(() =>
    vi.useFakeTimers({ now: new Date("2026-11-15T12:00:00.000Z"), toFake: ["Date"] }),
  );
  afterEach(() => vi.useRealTimers());
  const now = "2026-11";
  /** Current recorded in August 2024, saver last recorded in June 2024, card never recorded. */
  const history: BuildContextPackInput = {
    ...emptyUser,
    accounts: [
      { id: "c", name: "Current", type: "Current", balance: 900 },
      { id: "s", name: "Saver", type: "Saving", balance: 5000 },
      { id: "k", name: "Card", type: "Credit Card", balance: 300 },
    ],
    accountDetails: [
      { accountId: "c", year: 2024, month: 8, value: 500 },
      { accountId: "s", year: 2024, month: 6, value: 1000 },
    ],
  };

  it("counts only the accounts with a value that month, and says how many carry forward", async () => {
    const e = await snapshotOf(history, { asOfMonth: "2024-08" });
    // Current 500 (recorded) + saver 1,000 (carried from June); the card has no value.
    expect(e.result).toMatchObject({ netWorthGbp: 1500, accountCount: 2, debtCount: 0 });
    // One of the two counted accounts (the saver) repeats an earlier value.
    expect(e.result.notes[0]).toContain("1 of 2");
    for (const n of e.result.notes) {
      expect(n.length).toBeGreaterThan(0);
    }
    // Three accounts, two with values: 3 - 2 = 1 left out.
    expect(fields(e)).toEqual(["accountHistory.accounts"]);
    expect(e.missing[0]?.why).toContain("1 of 3");
    expect(e.missing[0]?.askUser.length).toBeGreaterThan(0);
    expect(e.provenance).toMatchObject({
      netWorthGbp: "account_history",
      monthlyIncomeGbp: "not_historical",
    });
  });

  it("counts an account they had but added later at its first balance, and says so", async () => {
    const e = await snapshotOf(
      {
        ...history,
        accounts: [
          { id: "c", name: "Current", type: "Current", balance: 900 },
          { id: "s", name: "Saver", type: "Saving", balance: 5000, heldBefore: true },
        ],
        accountDetails: [
          { accountId: "c", year: 2024, month: 6, value: 500 },
          { accountId: "s", year: 2024, month: 10, value: 4000 },
        ],
      },
      { asOfMonth: "2024-08" },
    );
    // Current 500 carried from June + saver 4,000, first recorded in October.
    expect(e.result).toMatchObject({ netWorthGbp: 4500, accountCount: 2 });
    // Only the current account repeats an earlier value; the saver is counted apart.
    expect(e.result.notes[0]).toContain("1 of 2");
    expect(e.result.notes[1]).toContain("added to Flump after 2024-08");
    expect(e.result.notes[1]).toContain("1 of 2");
  });

  it("asks for nothing when every account has a value that month", async () => {
    const e = await snapshotOf(
      { ...history, accounts: (history.accounts ?? []).filter((a) => a.id !== "k") },
      { asOfMonth: "2024-08" },
    );
    expect(e.missing).toEqual([]);
  });

  it("asks for history when no account has a value on or before that month", async () => {
    const e = await snapshotOf(history, { asOfMonth: "2024-05" });
    expect(fields(e)).toEqual(["accountHistory"]);
    expect(e.missing[0]?.why).toContain("2024-05");
    expect(e.missing[0]?.askUser.length).toBeGreaterThan(0);
  });

  it("asks for accounts when there are none, without reading any rows", async () => {
    const h = await connectTestClient(emptyUser);
    const spy = vi.spyOn(h.provider, "getAccountSnapshots");
    try {
      const e = await callResult(getFinancialSnapshotResult, h, "get_financial_snapshot", {
        asOfMonth: "2024-08",
      });
      expect(fields(e)).toEqual(["accounts"]);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      await h.close();
    }
  });

  it.each([
    // The old saver was closed in October 2024 with £250 recorded in June 2024.
    // August: 500 + 1,000 + 250 = 1,750. September carries the same values.
    ["2024-08", 1750, 3],
    ["2024-09", 1750, 3],
    // Closed by the end of October, so it is not in October: 500 + 1,000 = 1,500.
    ["2024-10", 1500, 2],
    ["2024-11", 1500, 2],
  ])("an account closed in October 2024, at the end of %s: %s", async (asOfMonth, total, count) => {
    const e = await snapshotOf(
      {
        ...history,
        closedAccounts: [
          { id: "o", name: "Old saver", type: "Saving", balance: 0, closedOn: "2024-10-09" },
        ],
        accountDetails: [
          ...(history.accountDetails ?? []),
          { accountId: "o", year: 2024, month: 6, value: 250 },
        ],
      },
      { asOfMonth },
    );
    expect(e.result).toMatchObject({ netWorthGbp: total, accountCount: count });
  });

  it("accepts the current month", async () => {
    const e = await snapshotOf(history, { asOfMonth: now });
    expect(e.result.asOfMonth).toBe(now);
  });

  it("refuses a month to come, and says what to ask for instead", async () => {
    const h = await connectTestClient(history);
    try {
      const args = { asOfMonth: "2999-01" };
      expect(await h.callJson("get_financial_snapshot", args)).toMatchObject({
        error: {
          code: "INVALID_ARGUMENT",
          field: "asOfMonth",
          message: expect.stringMatching(/future/),
          hint: expect.stringMatching(/current month/),
        },
      });
    } finally {
      await h.close();
    }
  });
});

const withoutBudget = async (data: BuildContextPackInput) => {
  const h = await connectTestClient(data, {
    dataAccess: { dataSets: ["accounts"], showPersonalDetails: false },
  });
  try {
    return await callResult(getFinancialSnapshotResult, h, "get_financial_snapshot");
  } finally {
    await h.close();
  }
};

describe("get_financial_snapshot with the budget not shared", () => {
  const BUDGET_FIGURES = [
    "monthlyIncomeGbp",
    "monthlyEssentialSpendGbp",
    "monthlySurplusAfterStoredMinimumsGbp",
    "emergencyRunwayMonths",
  ] as const;

  it("nulls the four budget figures, names the set, and keeps the balances", async () => {
    const shared = await snapshotOf(mixedAccountsWithHistory);
    const e = await withoutBudget(mixedAccountsWithHistory);
    expect(BUDGET_FIGURES.map((field) => e.result[field])).toEqual([null, null, null, null]);
    expect(e.missing).toEqual([notSharedMissing("budget", BUDGET_FIGURES.join(","))]);
    expect(e.provenance).toMatchObject({
      netWorthGbp: "account_balances",
      debtCount: "account_balances",
      ...Object.fromEntries(BUDGET_FIGURES.map((field) => [field, "not_shared"])),
    });
    expect(e.result.netWorthGbp).toBe(shared.result.netWorthGbp);
    expect(e.result.notes.some((n) => /not shared their budget/.test(n))).toBe(true);
  });

  it("asks for accounts too when there are none", async () => {
    const e = await withoutBudget(emptyUser);
    expect(e.missing).toHaveLength(2);
    expect(e.missing[0]?.field).toBe("accounts");
  });
});

describe("get_financial_snapshot says what net worth leaves out", () => {
  it("names a child's savings and uncounted pensions, each only when the user has some", async () => {
    const child = { id: "c", name: "Child", type: "Saving", balance: 700, childMoney: true };
    const pension = { id: "p", name: "Pension", type: "Pension", balance: 9000 };
    const saver = { id: "s", name: "Saver", type: "Saving", balance: 1000 };
    const netWorthBasis = { countProperty: true, countStudentLoan: false, countPension: false };
    const said = async (accounts: BuildContextPackInput["accounts"]) => {
      const { result } = await snapshotOf({ ...emptyUser, netWorthBasis, accounts });
      return {
        netWorth: result.netWorthGbp,
        child: result.notes.some((n) => /child's money/.test(n)),
        pension: result.notes.some((n) => /^Pensions are not counted/.test(n)),
      };
    };
    expect(await said([saver])).toEqual({ netWorth: 1000, child: false, pension: false });
    expect(await said([saver, child])).toEqual({ netWorth: 1000, child: true, pension: false });
    expect(await said([saver, pension])).toEqual({ netWorth: 1000, child: false, pension: true });
  });
});

describe("get_financial_snapshot with a line not set beside a set not shared", () => {
  it("leaves income out, since a line it cannot read may change it", async () => {
    const data: BuildContextPackInput = {
      ...emptyUser,
      accounts: [
        { id: "card", name: "Card", type: "Credit Card", balance: -500, monthlyContribution: 25 },
      ],
      budgetEntries: [
        entry({ id: "pay", category: "income", amount: 2000, isIncome: true }),
        entry({ id: "rent", category: "housing", linkKind: "housing" }),
        entry({ id: "card-line", category: "debt", linkKind: "debt", linkAccountId: "card" }),
      ],
    };
    const h = await connectTestClient(data, {
      dataAccess: {
        dataSets: ["accounts", "budget", "profile"],
        showPersonalDetails: false,
      },
    });
    try {
      const e = await callResult(getFinancialSnapshotResult, h, "get_financial_snapshot");
      expect(e.result.monthlyIncomeGbp).toBeNull();
      expect(e.provenance.monthlyIncomeGbp).toBe("not_available");
    } finally {
      await h.close();
    }
  });
});
