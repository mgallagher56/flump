import { describe, expect, it } from "vite-plus/test";
import {
  monthEnds,
  panelStart,
  debtsSummary,
  debtsTotalLabel,
  formatShare,
  holdingsSummary,
  holdingsTotalLabel,
  monthSource,
} from "./historyOverTime.js";

const amounts = { cash: 0, savings: 0, investments: 0, pensions: 0, property: 0, other: 0 };
const month = (value: string, carried: boolean, someCarried = false) => ({
  month: value,
  carried,
  someCarried,
  total: 100,
  amounts,
  shares: { ...amounts, pensions: 0.6 },
});
const holdings = (months: Array<ReturnType<typeof month>>, largest: "pensions" | null) => ({
  months,
  latest: months.at(-1) ?? null,
  largest,
  groups: [],
  working: null,
});

describe("what you own over time", () => {
  it("names the largest share, then how carried months show", () => {
    expect(
      holdingsSummary(
        holdings([month("2026-10", true), month("2026-11", true)], "pensions"),
        "2026-11",
      ),
    ).toBe(
      "The largest share is in pensions (60%). Filled dots mark recorded months. The open dot is this month's saved balances, not yet recorded.",
    );
    expect(holdingsSummary(holdings([month("2026-11", false, true)], null), "2026-11")).toBe(
      "What you own each month by kind of account. This month includes saved balances, not yet recorded.",
    );
  });

  it("says nothing with no months", () => {
    expect(holdingsSummary(holdings([], null), "2026-11")).toBe("");
  });
});

describe("what you owe over time", () => {
  const owed = { debts: 0, mortgages: 0, studentLoans: 0 };
  const months = [
    { month: "2026-05", carried: false, someCarried: false, total: 12_000, amounts: owed },
    { month: "2026-11", carried: false, someCarried: false, total: 9500, amounts: owed },
  ];
  const debts = {
    months,
    first: months[0] ?? null,
    last: months[1] ?? null,
    groups: [],
    working: null,
  };

  it("says which way it went, or the kinds when there is no change to give", () => {
    expect(debtsSummary({ ...debts, change: -2500 }, "2026-12")).toBe(
      "What you owe went down by £2,500 since May 2026.",
    );
    expect(debtsSummary({ ...debts, change: 2500 }, "2026-12")).toBe(
      "What you owe went up by £2,500 since May 2026.",
    );
    expect(debtsSummary({ ...debts, change: 0 }, "2026-12")).toBe(
      "What you owe is the same as in May 2026.",
    );
    expect(debtsSummary({ ...debts, change: null }, "2026-12")).toBe(
      "What you owe each month by kind of debt.",
    );
    expect(debtsSummary({ ...debts, first: null, change: null }, "2026-12")).toBe("");
  });
});

describe("the labels", () => {
  it("names months, shares, totals and the chart key", () => {
    expect(monthSource({ carried: true })).toBe("Carried forward");
    expect(monthSource({ carried: false })).toBe("Recorded");
    expect(formatShare(0.6)).toBe("60%");
    expect(formatShare(null)).toBe("0%");
    expect(holdingsTotalLabel("2026-11")).toBe("What you own in November 2026:");
    expect(debtsTotalLabel("2026-11")).toBe("What you owe in November 2026:");
    expect(panelStart(281_000)).toBe("from £281,000");
    expect(monthEnds("2026-01", "2026-09")).toEqual(["Jan", "Sep"]);
    expect(monthEnds("2025-09", "2026-11")).toEqual(["Sep 25", "Nov 26"]);
  });
});
