import { describe, expect, it } from "vite-plus/test";
import { selectSavedNetWorthSeries } from "./check-in.js";
import { formatFigureWorking } from "./figure-working.js";
import { DEFAULT_NET_WORTH_BASIS } from "./net-worth-basis.js";
import {
  holdingsRestAmount,
  selectDebtsOverTime,
  selectHoldingsChartGroups,
  selectHoldingsOverTime,
} from "./snapshot-holdings.js";
import type { NetWorthPoint, SnapshotAccountValue } from "./snapshots.js";

/** The value, failing the test when it is missing. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) {
    throw new Error("Expected a value");
  }
  return value;
}

const asset = (accountId: string, value: number, carried = false): SnapshotAccountValue => ({
  accountId,
  value,
  isLiability: false,
  carried,
});
const owed = (accountId: string, value: number): SnapshotAccountValue => ({
  accountId,
  value,
  isLiability: true,
  carried: false,
});
const carriedZeroCard: SnapshotAccountValue = { ...owed("card", 0), carried: true };
/** A point whose totals the selectors never read (they add up the accounts themselves). */
const point = (
  month: string,
  accounts: Array<SnapshotAccountValue>,
  allCarried = false,
): NetWorthPoint => ({
  month,
  netWorth: 0,
  totalAssets: 0,
  totalLiabilities: 0,
  accounts,
  addedAccountIds: [],
  allCarried,
});

const ACCOUNTS = [
  { id: "CUR", type: "Current" },
  { id: "sav", type: "Savings" },
  { id: "isa", type: "ISA" },
  { id: "pen", type: "Pension" },
  { id: "home", type: "Property" },
  { id: "iou", type: "Owed" },
  { id: "card", type: "Credit Card" },
  { id: "mort", type: "Mortgage" },
  { id: "sl", type: "Student Loan" },
];

describe("selectHoldingsOverTime", () => {
  it("splits what you own by group, with shares of the total", () => {
    // Cash 1,000 (ids are matched in any case), savings 3,000, investments 4,000, pensions
    // 12,000, property 0 here, other (an IOU) 0. Total 1,000 + 3,000 + 4,000 + 12,000 = 20,000.
    // Shares: 1,000 / 20,000 = 0.05; 3,000 / 20,000 = 0.15; 0.2; 0.6.
    const r = selectHoldingsOverTime(
      [
        point("2026-10", [
          asset("cur", 1000),
          asset("sav", 3000),
          asset("isa", 4000),
          asset("pen", 12_000),
        ]),
      ],
      ACCOUNTS,
    );
    expect(r.months).toEqual([
      {
        month: "2026-10",
        carried: false,
        someCarried: false,
        total: 20_000,
        amounts: {
          cash: 1000,
          savings: 3000,
          investments: 4000,
          pensions: 12_000,
          property: 0,
          other: 0,
        },
        shares: {
          cash: 0.05,
          savings: 0.15,
          investments: 0.2,
          pensions: 0.6,
          property: 0,
          other: 0,
        },
      },
    ]);
    expect(r.groups).toEqual(["cash", "savings", "investments", "pensions"]);
    expect(r.largest).toBe("pensions");
    expect(r.latest?.month).toBe("2026-10");
  });

  it("keeps an account below zero and every debt out of what you own", () => {
    // Current account at -250 (overdrawn) and a card: neither is owned. Property 200,000 and an
    // IOU 150 are. Total 200,000 + 150 = 200,150. Shares to 4 places: 150 / 200,150 = 0.000749...
    // = 0.0007; 200,000 / 200,150 = 0.99925... = 0.9993.
    const r = selectHoldingsOverTime(
      [
        point("2026-10", [
          asset("cur", -250),
          asset("home", 200_000),
          asset("iou", 150),
          owed("card", 900),
          owed("mort", 150_000),
        ]),
      ],
      ACCOUNTS,
    );
    expect(r.latest?.total).toBe(200_150);
    expect(r.latest?.amounts.cash).toBe(0);
    expect(r.latest?.amounts.property).toBe(200_000);
    expect(r.latest?.amounts.other).toBe(150);
    expect(r.latest?.shares.other).toBe(0.0007);
    expect(r.latest?.shares.property).toBe(0.9993);
    expect(r.groups).toEqual(["property", "other"]);
    expect(r.working?.notes).toContain(
      "In October 2026, an account below zero counts with what you owe, as it does in net worth.",
    );
  });

  it("notes only the last month's account below zero, and its saved balances", () => {
    // September: current account -50 (overdrawn), savings 200. November: current account 100
    // carried (saved balance), savings 400 recorded: £500 in all. The working explains November, where nothing
    // is below zero, so no below-zero note; one owned account there is a saved balance.
    const r = selectHoldingsOverTime(
      [
        point("2026-09", [asset("cur", -50), asset("sav", 200)]),
        point("2026-11", [asset("cur", 100, true), asset("sav", 400)]),
      ],
      ACCOUNTS,
    );
    expect(r.months.map((m) => [m.carried, m.someCarried])).toEqual([
      [false, false],
      [false, true],
    ]);
    expect(r.working?.notes).toEqual([
      "Each share is that amount divided by £500, the total.",
      "Accounts with no check-in in November 2026 show their saved balances.",
    ]);
  });

  it("does not call a month partly saved for an account standing at zero", () => {
    const months = [point("2026-11", [asset("cur", 0, true), asset("sav", 400), carriedZeroCard])];
    expect(selectHoldingsOverTime(months, ACCOUNTS).months[0]?.someCarried).toBe(false);
    expect(selectDebtsOverTime(months, ACCOUNTS).months[0]?.someCarried).toBe(false);
  });

  it("counts an account missing from the list as other", () => {
    const r = selectHoldingsOverTime([point("2026-10", [asset("gone", 75)])], ACCOUNTS);
    expect(r.latest?.amounts.other).toBe(75);
    expect(r.latest?.total).toBe(75);
  });

  it("has no shares and no largest group when nothing is owned", () => {
    const r = selectHoldingsOverTime([point("2026-10", [owed("card", 500)])], ACCOUNTS);
    expect(r.latest?.total).toBe(0);
    expect(r.latest?.shares.cash).toBeNull();
    expect(r.largest).toBeNull();
    expect(r.groups).toEqual([]);
    // No share note when there is no total to divide by.
    expect(r.working?.notes).toBeUndefined();
  });

  it("picks the first group in order when two are largest", () => {
    const r = selectHoldingsOverTime(
      [point("2026-10", [asset("isa", 500), asset("sav", 500), asset("cur", 100)])],
      ACCOUNTS,
    );
    expect(r.largest).toBe("savings");
  });

  it("keeps carried months flagged and lists a group present in any month", () => {
    const r = selectHoldingsOverTime(
      [
        point("2026-09", [asset("sav", 100)]),
        point("2026-10", [asset("sav", 100, true)], true),
        point("2026-11", [asset("sav", 0), asset("pen", 300)]),
      ],
      ACCOUNTS,
    );
    expect(r.months.map((m) => [m.month, m.carried])).toEqual([
      ["2026-09", false],
      ["2026-10", true],
      ["2026-11", false],
    ]);
    // Savings is 0 in November but was 100 earlier, so it stays a group.
    expect(r.groups).toEqual(["savings", "pensions"]);
    expect(r.latest?.shares.savings).toBe(0);
    // An account at exactly zero is owned (nothing), not below zero: no below-zero note.
    expect(r.working?.notes).toEqual(["Each share is that amount divided by £300, the total."]);
  });

  it("returns nothing for an empty series", () => {
    expect(selectHoldingsOverTime([], ACCOUNTS)).toEqual({
      months: [],
      groups: [],
      latest: null,
      largest: null,
      working: null,
    });
  });

  it("explains the last month as its groups added up", () => {
    // 1,000 cash + 3,000 savings = 4,000; shares are divided by £4,000.
    const r = selectHoldingsOverTime(
      [
        point("2026-10", [asset("cur", 900), asset("sav", 2000)]),
        point("2026-11", [asset("cur", 1000), asset("sav", 3000)], true),
      ],
      ACCOUNTS,
      ["studentLoan"],
    );
    expect(r.working).toEqual({
      kind: "sum",
      figureLabel: "what you own",
      resultName: "What you own in November 2026",
      parts: [
        { labelKey: "cash", label: "in cash", sign: "+", amount: 1000 },
        { labelKey: "savings", label: "in savings", sign: "+", amount: 3000 },
      ],
      total: 4000,
      notes: [
        "Each share is that amount divided by £4,000, the total.",
        "November 2026 has no check-in yet, so its figures are your saved balances.",
        "Accounts you have chosen not to count (student loan) are left out.",
      ],
    });
    expect(formatFigureWorking(must(r.working)).text).toBe(
      "£1,000 in cash + £3,000 in savings = £4,000. Each share is that amount divided by £4,000, the total. November 2026 has no check-in yet, so its figures are your saved balances. Accounts you have chosen not to count (student loan) are left out.",
    );
  });
});

describe("selectDebtsOverTime", () => {
  it("splits what you owe into debts, mortgages and student loans each month", () => {
    // October: card 900 + overdrawn current account 250 = 1,150 debts; mortgage 150,000;
    // student loan 20,000. Total 1,150 + 150,000 + 20,000 = 171,150.
    // November: card 400, mortgage 149,500, student loan 20,100. Total 170,000.
    // Change: 170,000 - 171,150 = -1,150.
    const r = selectDebtsOverTime(
      [
        point("2026-10", [
          asset("cur", -250),
          asset("sav", 5000),
          owed("card", 900),
          owed("mort", 150_000),
          owed("sl", 20_000),
        ]),
        point("2026-11", [owed("card", 400), owed("mort", 149_500), owed("sl", 20_100)]),
      ],
      ACCOUNTS,
    );
    expect(r.months).toEqual([
      {
        month: "2026-10",
        carried: false,
        someCarried: false,
        total: 171_150,
        amounts: { debts: 1150, mortgages: 150_000, studentLoans: 20_000 },
      },
      {
        month: "2026-11",
        carried: false,
        someCarried: false,
        total: 170_000,
        amounts: { debts: 400, mortgages: 149_500, studentLoans: 20_100 },
      },
    ]);
    expect(r.groups).toEqual(["debts", "mortgages", "studentLoans"]);
    expect(r.first?.month).toBe("2026-10");
    expect(r.last?.month).toBe("2026-11");
    expect(r.change).toBe(-1150);
    expect(r.working).toEqual({
      kind: "sum",
      figureLabel: "what you owe",
      resultName: "What you owe in November 2026",
      parts: [
        { labelKey: "debts", label: "in debts", sign: "+", amount: 400 },
        { labelKey: "mortgages", label: "in mortgages", sign: "+", amount: 149_500 },
        { labelKey: "studentLoans", label: "in student loans", sign: "+", amount: 20_100 },
      ],
      total: 170_000,
      notes: [
        "In October 2026 you owed £171,150: £1,150 in debts, £150,000 in mortgages, £20,000 in student loans.",
      ],
    });
    // The overdrawn account is in October only. The working explains November, so it has no
    // below-zero note: that note describes the month the working explains, never an earlier one.
  });

  it("notes an account below zero in the month the working explains", () => {
    // November: card 300 + overdrawn current account 120 = 420 debts.
    const r = selectDebtsOverTime(
      [
        point("2026-10", [owed("card", 500)]),
        point("2026-11", [asset("cur", -120), owed("card", 300)]),
      ],
      ACCOUNTS,
    );
    expect(r.last?.amounts.debts).toBe(420);
    expect(r.working?.notes).toEqual([
      "In October 2026 you owed £500.",
      "In November 2026, an account below zero counts with what you owe, as it does in net worth.",
    ]);
  });

  it("gives a rise the same sign rule as a fall: last minus first", () => {
    // 600 - 250 = +350.
    const r = selectDebtsOverTime(
      [point("2026-09", [owed("card", 250)]), point("2026-10", [owed("card", 600)])],
      ACCOUNTS,
    );
    expect(r.change).toBe(350);
    expect(r.groups).toEqual(["debts"]);
    // One group: the first month's note has no breakdown.
    expect(r.working?.notes).toEqual(["In September 2026 you owed £250."]);
  });

  it("has no change with one month, and notes a carried last month", () => {
    const r = selectDebtsOverTime([point("2026-11", [owed("mort", 1000)], true)], ACCOUNTS, [
      "property",
    ]);
    expect(r.change).toBeNull();
    expect(r.first).toBe(r.last);
    expect(r.months[0]?.carried).toBe(true);
    expect(r.working?.notes).toEqual([
      "November 2026 has no check-in yet, so its figures are your saved balances.",
      "Accounts you have chosen not to count (property) are left out.",
    ]);
  });

  it("flags a month whose owed figures are partly carried, and notes it for the last month", () => {
    // September: an overdrawn current account carried (counts as owed) beside a recorded card.
    // October: only a carried savings account (owned, so not what you owe) beside a recorded card.
    // November: a carried card beside a recorded mortgage. Card 100 + mortgage 5 = 105 owed.
    const carriedCard: SnapshotAccountValue = { ...owed("card", 100), carried: true };
    const r = selectDebtsOverTime(
      [
        point("2026-09", [asset("cur", -20, true), owed("card", 100)]),
        point("2026-10", [asset("sav", 50, true), owed("card", 100)]),
        point("2026-11", [carriedCard, owed("mort", 5)]),
      ],
      ACCOUNTS,
    );
    expect(r.months.map((m) => [m.carried, m.someCarried])).toEqual([
      [false, true],
      [false, false],
      [false, true],
    ]);
    expect(r.last?.total).toBe(105);
    expect(r.working?.notes).toContain(
      "Accounts with no check-in in November 2026 show their saved balances.",
    );
  });

  it("treats an owed account of unknown type as a debt", () => {
    const r = selectDebtsOverTime([point("2026-11", [owed("gone", 80)])], ACCOUNTS);
    expect(r.last?.amounts.debts).toBe(80);
  });

  it("returns nothing for an empty series", () => {
    expect(selectDebtsOverTime([], ACCOUNTS)).toEqual({
      months: [],
      groups: [],
      first: null,
      last: null,
      change: null,
      working: null,
    });
  });
});

describe("the selectors over the saved series", () => {
  it("add up to net worth each month, joint shares and the basis applied", () => {
    // Basis counts the student loan. Joint savings at 50%: 8,000 / 2 = 4,000 in October.
    // October: own 2,000 cash + 4,000 savings = 6,000; owe 1,000 card + 10,000 student loan
    // = 11,000. Net worth 6,000 - 11,000 = -5,000.
    // November has no rows: saved balances. Cash 2,500, joint savings 9,000 / 2 = 4,500, card
    // 800, student loan 9,900. Own 7,000; owe 10,700; net worth -3,700.
    const accounts = [
      { id: "C", type: "Current", balance: 2500 },
      { id: "J", type: "Savings", balance: 9000, ownership: "joint", sharePercent: 50 },
      { id: "K", type: "Credit Card", balance: -800 },
      { id: "L", type: "Student Loan", balance: -9900 },
    ];
    const details = [
      { accountId: "C", year: 2026, month: 10, value: 2000 },
      { accountId: "J", year: 2026, month: 10, value: 8000 },
      { accountId: "K", year: 2026, month: 10, value: -1000 },
      { accountId: "L", year: 2026, month: 10, value: -10_000 },
    ];
    const basis = { ...DEFAULT_NET_WORTH_BASIS, countStudentLoan: true, countPension: true };
    const series = selectSavedNetWorthSeries(accounts, details, "2026-11", basis);
    const own = selectHoldingsOverTime(series, accounts);
    const owe = selectDebtsOverTime(series, accounts);
    expect(own.months.map((m) => m.total)).toEqual([6000, 7000]);
    expect(own.months.map((m) => m.amounts.savings)).toEqual([4000, 4500]);
    expect(owe.months.map((m) => m.total)).toEqual([11_000, 10_700]);
    expect(owe.months.map((m) => m.amounts.studentLoans)).toEqual([10_000, 9900]);
    expect(series.map((p) => p.netWorth)).toEqual([-5000, -3700]);
    // Owned minus owed is net worth every month: 6,000 - 11,000 = -5,000; 7,000 - 10,700 = -3,700.
    expect(own.months.map((m, i) => m.total - (owe.months[i]?.total ?? 0))).toEqual([-5000, -3700]);
    expect(owe.months.map((m) => m.carried)).toEqual([false, true]);

    // Without the student loan counted it is not in the series, so not in what you owe.
    const noLoan = selectDebtsOverTime(
      selectSavedNetWorthSeries(accounts, details, "2026-11", DEFAULT_NET_WORTH_BASIS),
      accounts,
    );
    expect(noLoan.groups).toEqual(["debts"]);
    expect(noLoan.months.map((m) => m.total)).toEqual([1000, 800]);
  });

  it("add up to net worth with an overdrawn account, property switched off and a carried month", () => {
    // Basis leaves property and mortgages out, so the home (250,000) and the mortgage are never
    // in either total.
    // September (recorded): current account -150 (overdrawn) counts with what you owe; card 600.
    //   Own 0. Owe 600 + 150 = 750. Net worth -150 - 600 = -750.
    // October (no rows, carried): the September figures carried forward. Own 0, owe 750,
    //   net worth -750.
    // November (current account 300 and card 400 recorded; the home and mortgage have no row,
    //   but are left out anyway). Own 300, owe 400, net worth 300 - 400 = -100.
    const accounts = [
      { id: "C", type: "Current", balance: 300 },
      { id: "H", type: "Property", balance: 250_000 },
      { id: "M", type: "Mortgage", balance: -180_000 },
      { id: "K", type: "Credit Card", balance: -400 },
    ];
    const details = [
      { accountId: "C", year: 2026, month: 9, value: -150 },
      { accountId: "H", year: 2026, month: 9, value: 250_000 },
      { accountId: "M", year: 2026, month: 9, value: -181_000 },
      { accountId: "K", year: 2026, month: 9, value: -600 },
      { accountId: "C", year: 2026, month: 11, value: 300 },
      { accountId: "K", year: 2026, month: 11, value: -400 },
    ];
    const basis = { ...DEFAULT_NET_WORTH_BASIS, countProperty: false };
    const series = selectSavedNetWorthSeries(accounts, details, "2026-11", basis);
    const own = selectHoldingsOverTime(series, accounts);
    const owe = selectDebtsOverTime(series, accounts);
    expect(series.map((p) => p.month)).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(series.map((p) => p.netWorth)).toEqual([-750, -750, -100]);
    expect(own.months.map((m) => m.total)).toEqual([0, 0, 300]);
    expect(owe.months.map((m) => m.total)).toEqual([750, 750, 400]);
    expect(owe.months.map((m) => m.amounts.debts)).toEqual([750, 750, 400]);
    expect(owe.months.map((m) => m.amounts.mortgages)).toEqual([0, 0, 0]);
    expect(own.months.map((m) => m.amounts.property)).toEqual([0, 0, 0]);
    // Owned minus owed: 0 - 750 = -750; 0 - 750 = -750; 300 - 400 = -100.
    expect(own.months.map((m, i) => m.total - (owe.months[i]?.total ?? 0))).toEqual([
      -750, -750, -100,
    ]);
    // October is carried, never recorded; November is recorded.
    expect(own.months.map((m) => m.carried)).toEqual([false, true, false]);
    expect(owe.months.map((m) => m.carried)).toEqual([false, true, false]);
    // The working explains November, where nothing is below zero: no below-zero note.
    expect(owe.working?.notes).toEqual(["In September 2026 you owed £750."]);
  });
});

describe("selectHoldingsChartGroups", () => {
  const holdings = selectHoldingsOverTime(
    [
      point("2026-11", [
        asset("cur", 100),
        asset("sav", 400),
        asset("isa", 300),
        asset("pen", 900),
        asset("home", 200),
        asset("iou", 5000),
      ]),
    ],
    ACCOUNTS,
  );

  it("draws every group when they fit", () => {
    const four = selectHoldingsOverTime(
      [point("2026-11", [asset("cur", 1), asset("sav", 2), asset("isa", 3), asset("iou", 4)])],
      ACCOUNTS,
    );
    expect(selectHoldingsChartGroups(four, 4)).toEqual({
      shown: ["investments", "savings", "cash", "other"],
      rest: [],
    });
  });

  it("keeps the largest named groups and folds the rest, other included, into one", () => {
    // Named groups by size: pensions 900, savings 400, investments 300, property 200, cash 100.
    // Other (5,000) is never kept on its own when folding. Four series: three kept plus Other.
    expect(selectHoldingsChartGroups(holdings, 4)).toEqual({
      shown: ["pensions", "savings", "investments"],
      rest: ["cash", "property", "other"],
    });
    // Three series on a phone: two kept plus Other.
    expect(selectHoldingsChartGroups(holdings, 3)).toEqual({
      shown: ["pensions", "savings"],
      rest: ["cash", "investments", "property", "other"],
    });
    // 100 cash + 200 property + 5,000 other = 5,300.
    expect(holdingsRestAmount(must(holdings.latest), ["cash", "property", "other"])).toBe(5300);
  });

  it("breaks a tie by group order and never draws fewer than two series", () => {
    const tied = selectHoldingsOverTime(
      [point("2026-11", [asset("cur", 50), asset("sav", 50), asset("isa", 50)])],
      ACCOUNTS,
    );
    expect(selectHoldingsChartGroups(tied, 2)).toEqual({
      shown: ["cash"],
      rest: ["savings", "investments"],
    });
    expect(selectHoldingsChartGroups(tied, 1)).toEqual(selectHoldingsChartGroups(tied, 2));
    expect(selectHoldingsChartGroups(tied, Number.NaN)).toEqual(selectHoldingsChartGroups(tied, 2));
    expect(selectHoldingsChartGroups(tied, 3.9)).toEqual({
      shown: ["cash", "savings", "investments"],
      rest: [],
    });
  });

  it("folds with no last month as if every amount were zero", () => {
    expect(
      selectHoldingsChartGroups({ groups: ["cash", "savings", "pensions"], latest: null }, 2),
    ).toEqual({ shown: ["cash"], rest: ["savings", "pensions"] });
  });
});

describe("pence and labels", () => {
  it("adds pence without floating point error", () => {
    // 0.1 + 0.2 is 0.30000000000000004 in floating point; the groups are rounded to 0.30.
    const series = [
      point("2026-11", [asset("cur", 0.1), asset("CUR2", 0.2), owed("card", 0.1), owed("k2", 0.2)]),
    ];
    const accounts = [...ACCOUNTS, { id: "cur2", type: "Current" }, { id: "k2", type: "Loan" }];
    expect(selectHoldingsOverTime(series, accounts).latest?.amounts.cash).toBe(0.3);
    expect(selectDebtsOverTime(series, accounts).last?.amounts.debts).toBe(0.3);
  });

  it("names every group in the working", () => {
    const r = selectHoldingsOverTime(
      [
        point("2026-11", [
          asset("cur", 1),
          asset("sav", 2),
          asset("isa", 3),
          asset("pen", 4),
          asset("home", 5),
          asset("iou", 6),
        ]),
      ],
      ACCOUNTS,
    );
    // 1 + 2 + 3 + 4 + 5 + 6 = 21.
    expect(formatFigureWorking(must(r.working)).sentence).toBe(
      "£1 in cash + £2 in savings + £3 in investments + £4 in pensions + £5 in property + £6 in other accounts = £21.",
    );
  });

  it("has no notes on a debts working with nothing to note", () => {
    const r = selectDebtsOverTime([point("2026-11", [owed("mort", 90)])], ACCOUNTS);
    expect(r.last?.amounts.mortgages).toBe(90);
    expect(r.working?.notes).toBeUndefined();
  });
});
