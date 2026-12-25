import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_NET_WORTH_BASIS } from "./net-worth-basis.js";
import { selectDebtsOverTime, selectHoldingsOverTime } from "./snapshot-holdings.js";
import { selectNetWorthSeries } from "./snapshots.js";
import type { SnapshotRow } from "./snapshots.js";
import { selectYearHistory, selectYearSummaries, selectZeroBars } from "./year-history.js";

const ACCOUNTS = [
  { id: "s", name: "Rainy day", type: "Saving" },
  { id: "c", name: "Barclaycard", type: "Credit Card" },
  { id: "i", name: "ISA", type: "Investment" },
];
const row = (accountId: string, month: string, value: number): SnapshotRow => ({
  accountId,
  year: Number(month.slice(0, 4)),
  month: Number(month.slice(5)),
  value,
});
const ROWS = [
  row("s", "2024-10", 1000),
  row("c", "2024-10", -400),
  row("s", "2024-11", 1200),
  // Nothing in December 2024, so 2025 runs from November.
  row("s", "2025-03", 1500),
  row("i", "2025-06", 5000),
  row("c", "2025-11", -100),
  row("s", "2026-02", 900),
];
const NOW = "2026-04";
const build = (rows = ROWS, through = NOW) => {
  const series = selectNetWorthSeries(ACCOUNTS, rows, DEFAULT_NET_WORTH_BASIS, { through });
  return { series, years: selectYearSummaries(series, through) };
};

describe("selectYearSummaries", () => {
  it("runs each year between recorded months, oldest first", () => {
    // Oct 2024: 1000 - 400 = 600. Nov 2024: 1200 - 400 = 800.
    // Nov 2025: 1500 + 5000 - 100 = 6400. Feb 2026: 900 + 5000 - 100 = 5800.
    const { years } = build();
    expect(
      years.map((y) => [
        y.year,
        y.netWorth,
        y.comparison?.previousMonth.key,
        y.month,
        y.comparison?.netWorthChange,
        y.isCurrent,
      ]),
    ).toEqual([
      [2024, 800, "2024-10", "2024-11", 200, false],
      [2025, 6400, "2024-11", "2025-11", 5600, false],
      [2026, 5800, "2025-11", "2026-02", -600, true],
    ]);
  });

  it("each year's change starts where the one before ended, over a year with nothing recorded", () => {
    const { years } = build([row("s", "2022-05", 100), row("s", "2024-05", 250)], "2024-05");
    expect(years.map((y) => y.year)).toEqual([2022, 2024]);
    expect(years[0]?.comparison).toBeNull();
    expect(years[1]?.comparison).toMatchObject({
      netWorthChange: 150,
      previousMonth: { key: "2022-05" },
    });
  });

  it("says nothing of skipped months in the working: a year always spans months", () => {
    const working = build().years[1]?.comparison?.working;
    expect(working).toMatchObject({
      kind: "sum",
      parts: [
        { sign: "+", amount: 6400, label: "in November 2025" },
        { sign: "-", amount: 800, label: "in November 2024" },
      ],
      total: 5600,
    });
    expect(working?.notes).toBeUndefined();
  });

  it("is empty with nothing recorded", () => {
    expect(build([]).years).toEqual([]);
  });
});

const year = (n: number, rows = ROWS) => {
  const { series, years } = build(rows);
  return selectYearHistory(series, ACCOUNTS, years, n);
};

describe("selectYearHistory", () => {
  it("charts December before, then the year's own months", () => {
    const months = year(2025)?.series.map((p) => p.month);
    expect(months).toHaveLength(13);
    expect(months?.[0]).toBe("2024-12");
    expect(months?.at(-1)).toBe("2025-12");
    expect(year(2025)?.recordedMonths).toBe(3);
    // The first year starts where the history does; this one ends at the current month.
    expect(year(2024)?.series.map((p) => p.month)).toEqual(["2024-10", "2024-11", "2024-12"]);
    expect(year(2026)?.series.at(-1)?.month).toBe(NOW);
  });

  it("lists what you own then owe, and the effects add up to the year's change", () => {
    const history = year(2025);
    expect(history?.accounts).toEqual([
      {
        accountId: "i",
        name: "ISA",
        isLiability: false,
        previous: null,
        current: 5000,
        effect: 5000,
        carried: true,
      },
      {
        accountId: "s",
        name: "Rainy day",
        isLiability: false,
        previous: 1200,
        current: 1500,
        effect: 300,
        carried: true,
      },
      {
        accountId: "c",
        name: "Barclaycard",
        isLiability: true,
        previous: 400,
        current: 100,
        effect: 300,
        carried: false,
      },
    ]);
    const sum = history?.accounts.reduce((total, a) => total + a.effect, 0);
    expect(sum).toBe(history?.summary.comparison?.netWorthChange);
  });

  it("is null for a year with nothing recorded, and lists no accounts for one lone month", () => {
    expect(year(2023)).toBeNull();
    expect(year(2026, [row("s", "2026-02", 900)])?.accounts).toEqual([]);
  });
});

describe("an account already held, recorded in a later year", () => {
  it("says a past year's figure was added later, not carried forward", () => {
    const accounts = [
      ...ACCOUNTS,
      { id: "p", name: "Old savings", type: "Saving", heldBefore: true },
    ];
    const details = [...ROWS, row("p", "2026-02", 9000)];
    const series = selectNetWorthSeries(accounts, details, DEFAULT_NET_WORTH_BASIS, {
      through: NOW,
    });
    const years = selectYearSummaries(series, NOW);
    const changes = selectYearHistory(series, accounts, years, 2025)?.accounts;
    // Nothing was recorded for it in 2025, so it counts at 9,000 at both ends: no change.
    expect(changes?.find((a) => a.accountId === "p")).toMatchObject({
      previous: 9000,
      current: 9000,
      effect: 0,
      carried: true,
      addedLater: true,
    });
    expect(changes?.find((a) => a.accountId === "s")).not.toHaveProperty("addedLater");
  });
});

describe("an account closed since", () => {
  // The card is paid off and closed in December 2025.
  const accounts = ACCOUNTS.map((a) => (a.id === "c" ? { ...a, closedOn: "2025-12-04" } : a));
  const rows = [...ROWS, row("c", "2025-12", 0)];
  const { series, years } = build(rows);
  const listed = (n: number) =>
    selectYearHistory(series, accounts, years, n)?.accounts.map((a) => [
      a.accountId,
      a.previous,
      a.current,
      a.effect,
      a.carried,
    ]);

  it("is in the year it closed in, down to £0, and in none after", () => {
    // 2025 runs from November 2024 to December 2025: 400 owed, then nothing.
    expect(listed(2025)).toContainEqual(["c", 400, 0, 400, false]);
    expect(listed(2026)?.map(([id]) => id)).toEqual(["i", "s"]);
  });

  it("is not said to be carried forward when its year ends in a later month", () => {
    const later = accounts.map((a) => (a.id === "c" ? { ...a, closedOn: "2025-04-10" } : a));
    const built = build([...ROWS.filter((r) => r.month !== 11), row("c", "2025-04", 0)]);
    const card = selectYearHistory(built.series, later, built.years, 2025)?.accounts.find(
      (a) => a.accountId === "c",
    );
    expect(card).toMatchObject({ current: 0, carried: false });
  });
});

describe("a past year's own and owed months", () => {
  it("says a carried end month shows an earlier balance, never today's saved ones", () => {
    const { series, years } = build();
    const months = selectYearHistory(series, ACCOUNTS, years, 2025)?.series ?? [];
    const past = { endsAtSavedBalances: false };
    const earlier =
      "Accounts with no check-in in December 2025 show their balance from another month.";
    expect(selectHoldingsOverTime(months, ACCOUNTS, [], past).working?.notes).toContain(earlier);
    expect(selectDebtsOverTime(months, ACCOUNTS, [], past).working?.notes).toContain(earlier);
    expect(JSON.stringify(selectHoldingsOverTime(months, ACCOUNTS, [], past))).not.toContain(
      "your saved balances",
    );
  });
});

describe("selectZeroBars", () => {
  it("starts every bar at zero, and hangs one below zero from it", () => {
    expect(selectZeroBars([300, -100, 0])).toEqual({
      zero: 0.25,
      bars: [
        { bottom: 0.25, top: 1 },
        { bottom: 0, top: 0.25 },
        { bottom: 0.25, top: 0.25 },
      ],
    });
  });

  it("puts the line at the bottom when nothing is below zero, all zeros included", () => {
    expect(selectZeroBars([50, 100])).toEqual({
      zero: 0,
      bars: [
        { bottom: 0, top: 0.5 },
        { bottom: 0, top: 1 },
      ],
    });
    expect(selectZeroBars([0]).bars).toEqual([{ bottom: 0, top: 0 }]);
  });
});
