// @vitest-environment node
import { selectDebtsOverTime, selectHoldingsOverTime } from "@flump/finance-engine";
import type { NetWorthPoint, SnapshotAccountValue } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  carriedSentences,
  debtsRows,
  debtsSeries,
  debtsSummary,
  debtsTotalLabel,
  formatShare,
  holdingsRows,
  holdingsSeries,
  holdingsSummary,
  holdingsTotalLabel,
  monthSource,
  needsLegend,
} from "./holdingsModel";

const gbp = (v: number) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0,
  }).format(v);

const value = (accountId: string, v: number, isLiability = false): SnapshotAccountValue => ({
  accountId,
  value: v,
  isLiability,
  carried: false,
});
const point = (month: string, accounts: Array<SnapshotAccountValue>, allCarried = false) =>
  ({
    month,
    netWorth: 0,
    totalAssets: 0,
    totalLiabilities: 0,
    accounts,
    addedAccountIds: [],
    allCarried,
  }) satisfies NetWorthPoint;

const ACCOUNTS = [
  { id: "c", type: "Current" },
  { id: "s", type: "Savings" },
  { id: "p", type: "Pension" },
  { id: "k", type: "Credit Card" },
  { id: "m", type: "Mortgage" },
];

const m = (month: string, carried: boolean, someCarried = carried) => ({
  month,
  carried,
  someCarried,
});

describe("carriedSentences", () => {
  it("says nothing when every month is recorded", () => {
    expect(carriedSentences([m("2026-09", false), m("2026-10", false)], "2026-10")).toEqual([]);
  });

  it("names earlier carried months once", () => {
    expect(
      carriedSentences([m("2026-08", false), m("2026-09", true), m("2026-10", false)], "2026-10"),
    ).toEqual(["Months with no check-in show as dashed bars."]);
  });

  it("calls a carried current month this month's saved balances, not an earlier gap", () => {
    expect(carriedSentences([m("2026-10", false), m("2026-11", true)], "2026-11")).toEqual([
      "The dashed end is this month's saved balances, not yet recorded.",
    ]);
  });

  it("counts a carried last month that is not the current month as an earlier gap", () => {
    expect(carriedSentences([m("2026-10", false), m("2026-11", true)], "2026-12")).toEqual([
      "Months with no check-in show as dashed bars.",
    ]);
  });

  it("gives both sentences when both apply", () => {
    expect(
      carriedSentences([m("2026-09", true), m("2026-10", false), m("2026-11", true)], "2026-11"),
    ).toEqual([
      "Months with no check-in show as dashed bars.",
      "The dashed end is this month's saved balances, not yet recorded.",
    ]);
  });

  it("says a recorded current month includes saved balances, and never an earlier month", () => {
    // November has a check-in for some accounts and saved balances for the rest.
    expect(carriedSentences([m("2026-10", false), m("2026-11", false, true)], "2026-11")).toEqual([
      "This month's bar includes saved balances, not yet recorded.",
    ]);
    // A partly carried October is not this month: no sentence.
    expect(carriedSentences([m("2026-10", false, true), m("2026-11", false)], "2026-11")).toEqual(
      [],
    );
    // A partly carried last month that is not the current month: no sentence either.
    expect(carriedSentences([m("2026-10", false), m("2026-11", false, true)], "2026-12")).toEqual(
      [],
    );
  });
});

describe("holdingsSummary", () => {
  it("states the largest share, with no judgement", () => {
    // November: cash 1,000 + savings 3,000 + pension 6,000 = 10,000; pensions 6,000 / 10,000 = 60%.
    const holdings = selectHoldingsOverTime(
      [
        point("2026-10", [value("c", 900), value("s", 2900), value("p", 5900)]),
        point("2026-11", [value("c", 1000), value("s", 3000), value("p", 6000)]),
      ],
      ACCOUNTS,
    );
    expect(holdingsSummary(holdings, "2026-11")).toBe("The largest share is in pensions (60%).");
    expect(holdingsTotalLabel("2026-11")).toBe("What you own in November 2026:");
  });

  it("leaves out the share with nothing owned, and adds the carried sentence", () => {
    const holdings = selectHoldingsOverTime(
      [point("2026-10", [value("c", 50)]), point("2026-11", [value("c", 0)], true)],
      ACCOUNTS,
    );
    expect(holdingsSummary(holdings, "2026-11")).toBe(
      "What you own by group, month by month. The dashed end is this month's saved balances, not yet recorded.",
    );
  });

  it("is empty with no months", () => {
    expect(holdingsSummary(selectHoldingsOverTime([], ACCOUNTS), "2026-11")).toBe("");
  });
});

const twoMonths = (first: number, last: number) =>
  selectDebtsOverTime(
    [point("2026-05", [value("k", first, true)]), point("2026-11", [value("k", last, true)])],
    ACCOUNTS,
  );

describe("debtsSummary", () => {
  it("words a fall and a rise the same way (advice policy R1)", () => {
    // 12,000 to 9,500 and 9,500 to 12,000 are both a change of 2,500, in the same words.
    expect(debtsSummary(twoMonths(12_000, 9500), "2026-11", gbp)).toBe(
      "What you owe changed by £2,500 since May 2026.",
    );
    expect(debtsSummary(twoMonths(9500, 12_000), "2026-11", gbp)).toBe(
      "What you owe changed by £2,500 since May 2026.",
    );
    expect(debtsTotalLabel("2026-11")).toBe("What you owe in November 2026:");
  });

  it("states one month on its own, and is empty with none", () => {
    const one = selectDebtsOverTime([point("2026-11", [value("k", 300, true)])], ACCOUNTS);
    expect(debtsSummary(one, "2026-11", gbp)).toBe("What you owe by kind, month by month.");
    expect(debtsSummary(selectDebtsOverTime([], ACCOUNTS), "2026-11", gbp)).toBe("");
  });
});

const row = (values: Record<string, number>) => ({ values });

describe("chart series and rows", () => {
  it("gives each group one fixed colour whichever groups are drawn, the rest in grey", () => {
    // Pensions keep series6 whether they are drawn second (phone) or fourth (wide screen).
    expect(holdingsSeries({ shown: ["cash", "pensions"], rest: ["savings", "other"] })).toEqual([
      { key: "cash", name: "Cash", color: "series7" },
      { key: "pensions", name: "Pensions", color: "series6" },
      { key: "rest", name: "Everything else", color: "series8" },
    ]);
    expect(
      holdingsSeries({ shown: ["savings", "pensions", "property", "other"], rest: [] }).map(
        (s) => s.color,
      ),
    ).toEqual(["wealth", "series6", "primary", "series8"]);
  });

  it("gives cash a spare colour only when investments are drawn too, never a shared one", () => {
    // Investments take olive gold; primary (property) and wealth (savings) are drawn, so cash
    // takes series6, the first spare no drawn group has.
    expect(
      holdingsSeries({ shown: ["cash", "savings", "investments", "property"], rest: [] }).map(
        (s) => s.color,
      ),
    ).toEqual(["series6", "wealth", "series7", "primary"]);
    // With nothing else in its way cash takes primary, the first spare.
    expect(
      holdingsSeries({ shown: ["cash", "investments"], rest: ["pensions"] }).map((s) => s.color),
    ).toEqual(["primary", "series7", "series8"]);
    // Every drawn colour differs.
    const drawn = holdingsSeries({
      shown: ["cash", "investments", "pensions"],
      rest: ["property"],
    }).map((s) => s.color);
    expect(drawn).toEqual(["primary", "series7", "series6", "series8"]);
  });

  it("needs a legend at 4 series or when a series has no segment in the last month", () => {
    const three = [{ key: "a" }, { key: "b" }, { key: "c" }];
    expect(needsLegend(three, [row({ a: 1, b: 1, c: 1 })])).toBe(false);
    expect(needsLegend([...three, { key: "d" }], [row({ a: 1, b: 1, c: 1, d: 1 })])).toBe(true);
    // "c" is drawn in October but has nothing in November, so no end label can name it.
    expect(needsLegend(three, [row({ a: 1, b: 1, c: 5 }), row({ a: 1, b: 1, c: 0 })])).toBe(true);
    expect(needsLegend(three, [row({ a: 1, b: 1 })])).toBe(true);
  });

  it("puts the folded groups' sum in the rest column", () => {
    // October: savings 2,900 is drawn; cash 900 + pension 5,900 = 6,800 is the rest.
    const holdings = selectHoldingsOverTime(
      [point("2026-10", [value("c", 900), value("s", 2900), value("p", 5900)], true)],
      ACCOUNTS,
    );
    expect(holdingsRows(holdings, { shown: ["savings"], rest: ["cash", "pensions"] })).toEqual([
      {
        month: "2026-10",
        label: "Oct 26",
        carried: true,
        values: { savings: 2900, rest: 6800 },
      },
    ]);
    expect(holdingsRows(holdings, { shown: ["savings"], rest: [] })[0]?.values).toEqual({
      savings: 2900,
    });
  });

  it("draws what you owe in its area colours, only the groups present", () => {
    const debts = selectDebtsOverTime(
      [point("2026-10", [value("k", 400, true), value("m", 90_000, true)])],
      ACCOUNTS,
    );
    expect(debtsSeries(debts)).toEqual([
      { key: "debts", name: "Debts", color: "debt" },
      { key: "mortgages", name: "Mortgages", color: "primary" },
    ]);
    const withLoan = selectDebtsOverTime(
      [point("2026-10", [value("m", 90_000, true), value("l", 20_000, true)])],
      [...ACCOUNTS, { id: "l", type: "Student Loan" }],
    );
    expect(debtsSeries(withLoan).map((s) => [s.key, s.color])).toEqual([
      ["mortgages", "primary"],
      ["studentLoans", "series6"],
    ]);
    expect(debtsRows(debts)).toEqual([
      {
        month: "2026-10",
        label: "Oct 26",
        carried: false,
        values: { debts: 400, mortgages: 90_000 },
      },
    ]);
  });
});

describe("formatShare and monthSource", () => {
  it("formats a share as a whole percent, and a share of a £0 total as 0%", () => {
    expect(formatShare(0.4512)).toBe("45%");
    expect(formatShare(0)).toBe("0%");
    expect(formatShare(null)).toBe("0%");
  });

  it("names a month recorded or carried forward", () => {
    expect(monthSource({ carried: false })).toBe("Recorded");
    expect(monthSource({ carried: true })).toBe("Carried forward");
  });
});
