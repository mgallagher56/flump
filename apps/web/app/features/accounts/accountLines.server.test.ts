// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { accountLineChart, mortgageLineCharts } from "./accountLines.server";

const recorded = (accountId: string, month: number, value: number) => ({
  accountId,
  year: 2026,
  month,
  value,
});

const POT = { id: "pot", type: "Pension", balance: 10_000 };
const WORKPLACE = {
  annualSalary: 30_000,
  pensionPercent: 5,
  pensionEmployerPercent: 3,
};

describe("a page's balance line", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-15T12:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives savings in words and places, from the left and from the top", () => {
    const line = accountLineChart("savings", {
      accounts: [{ id: "sav", type: "Saving", balance: 1300, monthlyContribution: 100 }],
      closedAccounts: [],
      accountDetails: [recorded("sav", 11, 1200)],
    });
    expect(line?.all).toBeNull();
    expect(line?.year.title).toBe("Up £100 since November");
    // 1,300 + 12 x 100 = 2,500.
    expect(line?.year.summary).toMatch(/^Estimate: £2,500 a year from now, /);
    expect(line?.year.recorded[0]).toEqual([0, 100]);
    expect(line?.year.ahead.at(-1)).toEqual([100, 0]);
    // One month back and twelve ahead: now is 1/13 along.
    expect(line?.year.recorded.at(-1)?.[0]).toBe(7.69);
    expect(line?.year.carried).toEqual([false, true]);
  });

  it("keeps the months of an account closed since", () => {
    const line = accountLineChart("savings", {
      accounts: [{ id: "sav", type: "Saving", balance: 1000 }],
      closedAccounts: [{ id: "old", type: "Saving", balance: 0, closedOn: "2026-12-05" }],
      accountDetails: [recorded("sav", 11, 1000), recorded("old", 11, 500)],
    });
    expect(line?.year.title).toBe("Down £500 since November");
  });

  it("adds the workplace pension to the estimate, only where UK rules apply", () => {
    const rows = {
      accounts: [POT],
      closedAccounts: [],
      accountDetails: [recorded("pot", 11, 9800)],
    };
    // 5% and 3% of £30,000 is £200 a month: 10,000 + 12 x 200 = 12,400.
    const uk = accountLineChart("pension", {
      ...rows,
      userProfile: { ...WORKPLACE, country: "GB" },
    });
    expect(uk?.year.summary).toMatch(/^Estimate: £12,400 a year from now, if the same/);
    const elsewhere = accountLineChart("pension", {
      ...rows,
      userProfile: { ...WORKPLACE, country: "IE" },
    });
    expect(elsewhere?.year.summary).not.toContain("£12,400");
  });

  it("says a card's line leaves out an overdrawn current account", () => {
    const rows = {
      accounts: [{ id: "card", type: "Credit Card", balance: -3000 }],
      closedAccounts: [],
      accountDetails: [recorded("card", 11, -3100)],
    };
    const note = "Your overdrawn current account is not in this line.";
    expect(accountLineChart("debt", { ...rows, overdrawn: 1 })?.year.notes).toEqual([note]);
    expect(accountLineChart("debt", rows)?.year.notes).toEqual([]);
  });

  it("is null with nothing to draw", () => {
    expect(
      accountLineChart("debt", { accounts: [], closedAccounts: [], accountDetails: [] }),
    ).toBeNull();
  });

  it("gives each mortgage its own line, and none for another account", () => {
    const lines = mortgageLineCharts({
      accounts: [
        {
          id: "home",
          type: "Mortgage",
          balance: -100_000,
          interestRate: 6,
          monthlyContribution: 1000,
        },
        { id: "sav", type: "Saving", balance: 1300 },
      ],
      accountDetails: [recorded("home", 11, -100_500)],
    });
    expect(Object.keys(lines)).toEqual(["home"]);
    expect(lines.home?.year.title).toBe("Down £500 since November");
  });
});
