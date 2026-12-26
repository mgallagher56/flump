import type { BuildContextPackInput } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { shortId, shortIdKey } from "../../short-ids.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient, TEST_TOKEN } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { listAccountsResult } from "./listAccounts.js";

const listOf = async (data: BuildContextPackInput, args: Record<string, unknown> = {}) => {
  const h = await connectTestClient(data);
  try {
    return await callResult(listAccountsResult, h, "list_accounts", args);
  } finally {
    await h.close();
  }
};
const acc = (uuid: string) => shortId(shortIdKey(TEST_TOKEN), "acc", uuid);

const mortgage = (id: string, extra: Record<string, unknown>) =>
  ({ id, name: "Mortgage", type: "Mortgage", balance: 100_000, ...extra }) as never;

describe("list_accounts", () => {
  it("reports stored mortgage terms only when they are well formed", async () => {
    const e = await listOf({
      ...emptyUser,
      accounts: [
        // A term of 0 months is a stored, valid term; the date is a plain YYYY-MM-DD.
        mortgage("m1", { termMonths: 0, fixedRateEndDate: "2027-06-30" }),
        // A part month is not a term; text before the date is not a date.
        mortgage("m2", { termMonths: 12.5, fixedRateEndDate: "x2027-06-30" }),
        // A null term is not stored; text after the date is not a date.
        mortgage("m3", { termMonths: null, fixedRateEndDate: "2027-06-30x" }),
        // Nothing stored.
        mortgage("m4", {}),
      ],
    });
    const byId = Object.fromEntries(e.result.accounts.map((a) => [a.id, a]));
    expect(byId[acc("m1")]).toMatchObject({ termMonths: 0, fixedRateEndDate: "2027-06-30" });
    for (const id of ["m2", "m3", "m4"]) {
      expect(byId[acc(id)], id).toMatchObject({ termMonths: null, fixedRateEndDate: null });
    }
    expect(e.provenance).toMatchObject({ accounts: "account_balances" });
  });

  it("gives the monthly amount where one is stored, and null on a pension without", async () => {
    const e = await listOf({
      ...emptyUser,
      accounts: [
        { id: "p", name: "Pension", type: "Pension", balance: 1000, monthlyContribution: 150 },
        { id: "q", name: "Old pension", type: "Pension", balance: 900 },
        { id: "s", name: "Saver", type: "Saving", balance: 500, monthlyContribution: 50 },
        { id: "t", name: "Other saver", type: "Saving", balance: 500 },
      ],
    });
    const byId = Object.fromEntries(e.result.accounts.map((a) => [a.id, a]));
    expect(byId[acc("p")]).toMatchObject({ monthlyContributionGbp: 150 });
    expect(byId[acc("q")]).toMatchObject({ monthlyContributionGbp: null });
    expect(byId[acc("s")]).toMatchObject({ monthlyContributionGbp: 50 });
    expect("monthlyContributionGbp" in (byId[acc("t")] ?? {})).toBe(false);
  });

  const DETAILED = {
    ...emptyUser,
    accounts: [
      {
        id: "isa",
        name: "Saver",
        type: "Saving",
        accountSubtype: "junior_isa",
        childMoney: true,
        heldBefore: false,
        balance: 10,
      },
      {
        id: "card",
        name: "Card",
        type: "Credit Card",
        balance: -300,
        interestRate: 24.9,
        creditLimit: "5000.00",
        promoZeroPercentUntil: "2027-06-30",
        monthlyContribution: 40,
      },
      {
        id: "loan",
        name: "Student loan",
        type: "Student Loan",
        balance: -20_000,
        interestRate: 6,
        studentLoanPlan: "PLAN_2",
      },
      { id: "home", name: "Home", type: "Property", balance: 300_000, ownership: "joint" },
      mortgage("m", {
        repaymentType: "interest-only",
        accountSubtype: "residential_mortgage",
        linkedAccountId: "home",
        ratePeriods: [{ startDate: "2024-01-01", endDate: "2025-12-31", ratePct: 4.5 }],
      }),
    ],
  } as BuildContextPackInput;

  it("gives every saved detail stage_changes can edit", async () => {
    const e = await listOf(DETAILED);
    const byId = Object.fromEntries(e.result.accounts.map((a) => [a.id, a]));
    expect(byId[acc("isa")]).toMatchObject({
      type: "Saving",
      accountSubtype: "junior_isa",
      category: "childSavings",
      heldBefore: false,
      ownership: "sole",
    });
    expect(byId[acc("card")]).toMatchObject({
      type: "Credit Card",
      creditLimitGbp: 5000,
      promoZeroPercentUntil: "2027-06-30",
      monthlyContributionGbp: 40,
      heldBefore: true,
    });
    expect(byId[acc("loan")]).toMatchObject({ studentLoanPlan: "PLAN_2" });
    expect(byId[acc("home")]).toMatchObject({ ownership: "joint", sharePercent: 50 });
    expect(byId[acc("m")]).toMatchObject({
      repaymentType: "interest-only",
      linkedAccountId: acc("home"),
      ratePeriods: [{ startDate: "2024-01-01", endDate: "2025-12-31", ratePct: 4.5 }],
    });
    expect(byId[acc("home")]).not.toHaveProperty("accountSubtype");
    expect(byId[acc("home")]).not.toHaveProperty("creditLimitGbp");
  });

  it("lists closed accounts apart, with the version that opens one again", async () => {
    const e = await listOf({
      ...emptyUser,
      accounts: [{ id: "open", name: "Barclays saver", type: "Saving", balance: 10 }],
      closedAccounts: [
        {
          id: "shut",
          name: "Monzo saver",
          type: "Saving",
          balance: 0,
          closedOn: "2026-11-03",
          updatedAt: "2026-11-03T10:00:00.000Z",
        },
      ],
    });
    expect(e.result.accounts.map((a) => a.id)).toEqual([acc("open")]);
    expect(e.result.returnedCount).toBe(1);
    expect(e.result.closedAccounts).toEqual([
      {
        id: acc("shut"),
        version: expect.any(String),
        label: "Saving Account #2",
        type: "Saving",
        closedOn: "2026-11-03",
      },
    ]);
    expect(JSON.stringify(e)).not.toContain("Monzo");
  });

  it("keeps what borrowing costs to the debt choice", async () => {
    const h = await connectTestClient(DETAILED, {
      dataAccess: { dataSets: ["accounts", "profile", "budget"], showPersonalDetails: false },
    });
    try {
      const e = await callResult(listAccountsResult, h, "list_accounts", {});
      const text = JSON.stringify(e);
      for (const hidden of ["creditLimitGbp", "promoZero", "PLAN_2", "ratePeriods", "24.9"]) {
        expect(text, hidden).not.toContain(hidden);
      }
      const card = e.result.accounts.find((a) => a.id === acc("card"));
      expect(card).not.toHaveProperty("monthlyContributionGbp");
    } finally {
      await h.close();
    }
  });

  it("keeps a student loan's payment to the debt choice, and gives a joint account's whole one", async () => {
    const data: BuildContextPackInput = {
      ...emptyUser,
      accounts: [
        { id: "u", name: "Uni", type: "Student Loan", balance: 9000, monthlyContribution: 137 },
        {
          id: "j",
          name: "Ours",
          type: "Saving",
          balance: 800,
          monthlyContribution: 200,
          ownership: "joint",
          sharePercent: 50,
        },
      ],
    };
    for (const [dataSets, loan] of [
      [["accounts"], undefined],
      [["accounts", "debt"], 137],
    ] as const) {
      const h = await connectTestClient(data, {
        dataAccess: { dataSets: [...dataSets], showPersonalDetails: false },
      });
      try {
        const { result } = await callResult(listAccountsResult, h, "list_accounts", {});
        const byId = new Map(result.accounts.map((a) => [a.id, a]));
        expect(byId.get(acc("u"))?.monthlyContributionGbp).toBe(loan);
        // Half of 800 is the person's; the monthly 200 is what stage_changes takes.
        expect(byId.get(acc("j"))).toMatchObject({ balanceGbp: 400, monthlyContributionGbp: 200 });
      } finally {
        await h.close();
      }
    }
  });

  it("refers to a debt with no APR by its fixed reference in the question", async () => {
    const e = await listOf({
      ...emptyUser,
      accounts: [{ id: "k", name: "Amex Gold", type: "Credit Card", balance: 300 }],
    });
    expect(e.missing).toHaveLength(1);
    expect(e.missing[0]?.field).toBe(`accounts.${acc("k")}.interestRatePct`);
    expect(e.missing[0]?.why).toContain(`Debt account #1 (${acc("k")})`);
    expect(e.missing[0]?.askUser).toContain("Debt account #1");
  });

  it("folds more than five debts with no APR into one entry with the count", async () => {
    const cards = [1, 2, 3, 4, 5, 6].map((i) => ({
      id: `k${i}`,
      name: "Card",
      type: "Credit Card",
      balance: 100,
    }));
    const e = await listOf({ ...emptyUser, accounts: cards });
    // Six debts, four listed one by one: 6 - 4 = 2 more in the folded entry.
    expect(e.missing).toHaveLength(5);
    expect(e.missing[4]?.field).toBe("accounts.interestRatePct");
    expect(e.missing[4]?.why).toMatch(/\S \(2 more not listed\.\)$/);
    expect(e.missing[4]?.askUser.length).toBeGreaterThan(0);
  });
});
