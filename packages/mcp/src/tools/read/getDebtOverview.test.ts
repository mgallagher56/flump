import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { InMemoryDataSet } from "../../provider/in-memory.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient } from "../../testing/client.js";
import { emptyUser, mixedAccountsWithHistory } from "../../testing/personas.js";
import { getDebtOverviewResult } from "./getDebtOverview.js";
import { listAccountsResult } from "./listAccounts.js";

async function overview(data: InMemoryDataSet, currency?: string) {
  const h = await connectTestClient(data, { ...(currency && { currency }) });
  try {
    const e = await callResult(getDebtOverviewResult, h, "get_debt_overview");
    const accounts = await callResult(listAccountsResult, h, "list_accounts");
    return { e, accounts: accounts.result.accounts };
  } finally {
    await h.close();
  }
}

const card = (n: number) => ({
  id: `card_${n}`,
  name: `Card ${n}`,
  type: "Credit Card",
  balance: 1000,
});

describe("get_debt_overview", () => {
  it("names each debt with the same id and label as list_accounts", async () => {
    const { e, accounts } = await overview(mixedAccountsWithHistory);
    expect(e.result.debts).toHaveLength(2);
    for (const d of e.result.debts) {
      const acct = accounts.find((a) => a.id === d.id);
      expect(acct, d.id).toBeDefined();
      expect(d.label).toBe(acct?.label);
    }
  });

  it("asks for an unrecorded APR under a field naming that debt", async () => {
    const { e } = await overview(mixedAccountsWithHistory);
    const cardDebt = e.result.debts.find((d) => d.type === "credit_card");
    expect(e.missing).toHaveLength(1);
    expect(e.missing[0]?.field).toBe(`debts.${cardDebt?.id}.aprPct`);
    expect(e.missing[0]?.why).toContain(cardDebt?.id);
    expect(e.missing[0]?.askUser.length).toBeGreaterThan(0);
    expect(e.provenance.debts).toBe("account_balances");
  });

  it("explains the student loan rule, the partial average, the estimated minimum and the null date", async () => {
    // The card has no APR and no stored minimum; the loan has both.
    const { e } = await overview(mixedAccountsWithHistory);
    const notes = e.result.notes;
    expect(notes).toHaveLength(4);
    expect(notes.some((n) => /Student loans/.test(n))).toBe(true);
    expect(notes.some((n) => /weightedAprPct/.test(n))).toBe(true);
    expect(notes.some((n) => /estimates/.test(n))).toBe(true);
    expect(e.result.debtFreeDateOnMinimums).toBeNull();
    expect(notes.some((n) => /debtFreeDateOnMinimums is null/.test(n))).toBe(true);
  });

  it("answers in the person's own currency, in its words and its envelope", async () => {
    const { e, accounts } = await overview(mixedAccountsWithHistory, "EUR");
    expect(accounts.length).toBeGreaterThan(0);
    expect(e.currency).toBe("EUR");
    expect(e.result.notes.join(" ")).toContain("the greater of €25");
    expect(JSON.stringify(e)).not.toContain("£");
    // The next person's answer is in theirs.
    expect((await overview(mixedAccountsWithHistory)).e.currency).toBe("GBP");
  });

  it("has only the student loan note when every APR and minimum is recorded and the date is known", async () => {
    const { e } = await overview({
      ...emptyUser,
      accounts: [
        {
          id: "loan",
          name: "Loan",
          type: "Loan",
          balance: 2400,
          interestRate: 6,
          monthlyContribution: 200,
        },
      ],
    });
    expect(e.result.debtFreeDateOnMinimums).not.toBeNull();
    expect(e.result.notes).toHaveLength(1);
    expect(e.result.notes[0]).toMatch(/Student loans/);
    expect(e.missing).toEqual([]);
  });

  it("with no accounts asks for them and adds no debt notes", async () => {
    const { e } = await overview(emptyUser);
    expect(e.result.debts).toEqual([]);
    expect(e.missing.map((m) => m.field)).toEqual(["accounts"]);
    expect(e.result.notes).toHaveLength(1);
  });

  it("folds more than five unrecorded APRs into one question about all of them", async () => {
    const { e } = await overview({ ...emptyUser, accounts: [1, 2, 3, 4, 5, 6].map(card) });
    // At most five entries: four named debts, then one aggregate for the other two.
    expect(e.missing).toHaveLength(5);
    const last = e.missing[4];
    expect(last?.field).toBe("debts.aprPct");
    expect(last?.why).toMatch(/2 more not listed/);
    // The aggregate still says why, before the count.
    expect(last?.why.replace(/\s*\(2 more not listed\.\)$/, "").length).toBeGreaterThan(0);
    expect(last?.askUser.length).toBeGreaterThan(0);
  });

  it("adds up overdrawn current accounts", async () => {
    const { e } = await overview({
      ...emptyUser,
      accounts: [
        { id: "c1", name: "Current 1", type: "Current", balance: -300 },
        { id: "c2", name: "Current 2", type: "Current", balance: -150.5 },
        { id: "c3", name: "Current 3", type: "Current", balance: 900 },
      ],
    });
    // Overdrawn by 300 and 150.50; the account in credit adds nothing: 450.50.
    expect(e.result.overdrawnGbp).toBe(450.5);
  });
});

/** The UK month `ahead` months from now, as YYYY-MM-01. */
function monthAhead(ahead: number): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const index = year * 12 + (month - 1) + ahead;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-01`;
}

describe("get_debt_overview paid-off-by months", () => {
  const LOAN = {
    id: "loan_1",
    name: "Car loan",
    type: "Loan",
    balance: 1200,
    interestRate: 0,
  };
  const SAVER = { id: "saver_1", name: "Saver", type: "Saving", balance: 500 };

  it("lists a debt's month with the payment it takes, as the account page says it", async () => {
    const target = monthAhead(12);
    const { e } = await overview({
      ...emptyUser,
      accounts: [LOAN, SAVER],
      savingsGoals: [
        {
          id: "g-payoff",
          accountId: "loan_1",
          targetAmount: null,
          targetDate: target,
          label: null,
          updatedAt: "2026-12-01T09:00:00.000Z",
        },
        // A savings goal on the saver is not a paid-off-by month.
        {
          id: "g-saver",
          accountId: "saver_1",
          targetAmount: null,
          targetDate: target,
          label: null,
          updatedAt: "2026-12-01T09:00:00.000Z",
        },
        // Neither is a goal with an amount saved on a debt before paid-off-by months.
        {
          id: "g-older",
          accountId: "loan_1",
          targetAmount: 300,
          targetDate: null,
          label: null,
          updatedAt: "2026-12-01T09:00:00.000Z",
        },
      ],
    });
    expect(e.result.payoffGoals).toHaveLength(1);
    const goal = e.result.payoffGoals[0];
    // £1,200 at 0% over the 12 payments up to and including the month: £1,200 / 12 = £100 a
    // month, with no interest.
    expect(goal).toMatchObject({
      targetMonth: target.slice(0, 7),
      status: "plan",
      monthlyNeededGbp: 100,
      months: 12,
      interestGbp: 0,
      extraNeededGbp: null,
      savedPaymentClearsBy: null,
      version: '"2026-12-01T09:00:00.000Z"',
    });
    expect(goal?.id).toMatch(/^goal_[0-9a-f]{12}$/);
    expect(goal?.accountId).toBe(e.result.debts[0]?.id);
    expect(goal?.lines).toEqual([
      expect.stringMatching(
        /^To clear it by [A-Z][a-z]+ \d{4}: about £100 a month for 12 months\.$/,
      ),
    ]);
  });

  it("works nothing out without a rate, and adds the lenders' note on a mortgage", async () => {
    const target = monthAhead(24);
    const goal = (id: string, accountId: string) => ({
      id,
      accountId,
      targetAmount: null,
      targetDate: target,
      label: null,
      updatedAt: "2026-12-01T09:00:00.000Z",
    });
    const { e } = await overview({
      ...emptyUser,
      accounts: [
        { id: "card_x", name: "Card", type: "Credit Card", balance: 900 },
        { id: "mort_1", name: "Home", type: "Mortgage", balance: 120_000, interestRate: 0 },
      ],
      savingsGoals: [goal("g-card", "card_x"), goal("g-home", "mort_1")],
    });
    const [cardGoal, homeGoal] = e.result.payoffGoals;
    expect(cardGoal).toMatchObject({ status: "no-apr", monthlyNeededGbp: null });
    expect(cardGoal?.lines).toEqual(["Add the interest rate to see the monthly payment it takes."]);
    // £120,000 at 0% over 24 payments: £5,000 a month.
    expect(homeGoal).toMatchObject({ status: "plan", monthlyNeededGbp: 5000, months: 24 });
    expect(homeGoal?.lines.at(-1)).toBe(
      "Lenders often limit how much you can overpay each year, and some charge for paying off early.",
    );
  });
});

describe("get_debt_overview: the month a saved payment clears a debt by", () => {
  // Pinned to a month with one figure, so the leading zero is checked whatever today is.
  beforeEach(() =>
    vi.useFakeTimers({ now: new Date("2027-03-15T12:00:00.000Z"), toFake: ["Date"] }),
  );
  afterEach(() => vi.useRealTimers());

  it("gives it as YYYY-MM, and reads a target date with a time on it as its month", async () => {
    const target = monthAhead(24);
    const { e } = await overview({
      ...emptyUser,
      accounts: [
        {
          id: "loan_1",
          name: "Car loan",
          type: "Loan",
          balance: 1200,
          interestRate: 0,
          monthlyContribution: 100,
        },
      ],
      savingsGoals: [
        {
          id: "g",
          accountId: "loan_1",
          targetAmount: null,
          targetDate: `${target}T00:00:00.000Z`,
          label: null,
          updatedAt: "2026-12-01T09:00:00.000Z",
        },
        {
          id: "g-gone",
          accountId: "an-account-since-deleted",
          targetAmount: null,
          targetDate: target,
          label: null,
          updatedAt: "2026-12-01T09:00:00.000Z",
        },
      ],
    });
    expect(e.result.payoffGoals).toHaveLength(1);
    // £1,200 at 0%: £50 a month for 24 months would do, and the saved £100 takes 12.
    expect(e.result.payoffGoals[0]).toMatchObject({
      targetMonth: target.slice(0, 7),
      monthlyNeededGbp: 50,
      savedPaymentClearsBy: "2028-03",
    });
    expect(e.provenance).toMatchObject({ debts: "account_balances", payoffGoals: "account_goals" });
  });
});
