// @vitest-environment node
import { DEFAULT_NET_WORTH_BASIS } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  addMonths,
  changeSinceSentence,
  formatMonth,
  historyCountLabel,
  buildSnapshotHistory as historyFor,
  historySourceLabel,
  latestRecordedMonth,
  latestUnrecordedMonth,
  londonDate,
  londonMonth,
  nextCheckInDate,
  projectFromSnapshot,
  recordedMonthSet,
  toChartPoints,
  toLinePoints,
} from "./snapshotModel";

// These tests cover the default net worth choices; the choices themselves are tested below.
// The check-in list form (`buildCheckInRows`, `buildSnapshotPayload`) is tested in the engine.
type Args<F extends (...a: Array<never>) => unknown> = Parameters<F>;
const buildSnapshotHistory = (
  accounts: Args<typeof historyFor>[0],
  details: Args<typeof historyFor>[1],
  current: string,
) => historyFor(accounts, details, current, DEFAULT_NET_WORTH_BASIS);

const CURRENT = "a0000000-0000-4000-8000-000000000001";
const ISA = "a0000000-0000-4000-8000-000000000002";
const MORTGAGE = "a0000000-0000-4000-8000-000000000003";
const BANK = "a0000000-0000-4000-8000-000000000004";

const accounts = [
  { id: CURRENT, name: "Current account", type: "Current", balance: 1500 },
  { id: ISA, name: "Stocks ISA", type: "ISA", balance: 20_000 },
  { id: MORTGAGE, name: "Mortgage", type: "Mortgage", balance: -180_000 },
  { id: BANK, name: "Joint account", type: "Current", balance: 900, connectionId: "c1" },
];

/** The same accounts with no saved balance, for tests about recorded months only. */
const historyOnly = accounts.map(({ balance: _balance, ...account }) => account);

const row = (accountId: string, year: number, month: number, value: number) => ({
  accountId,
  year,
  month,
  value,
});

describe("month helpers", () => {
  it("uses the Europe/London month, so 00:30 BST on the 1st is the new month", () => {
    // 2026-10-01 00:30 BST is 2026-09-30 23:30 UTC.
    expect(londonMonth(new Date("2026-09-30T23:30:00Z"))).toBe("2026-10");
    // In GMT, midnight London is midnight UTC.
    expect(londonMonth(new Date("2026-11-30T23:30:00Z"))).toBe("2026-11");
  });

  it("adds months across a year end and formats them in en-GB", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(formatMonth("2026-11")).toBe("November 2026");
    expect(
      nextCheckInDate({ today: "2026-11-18", checkInDay: null, lastRecordedMonth: "2026-11" }),
    ).toBe("1 December 2026");
    expect(
      nextCheckInDate({ today: "2026-11-05", checkInDay: 28, lastRecordedMonth: "2026-10" }),
    ).toBe("28 November 2026");
    expect(londonDate(new Date("2026-11-30T23:30:00Z"))).toBe("2026-11-30");
    expect(londonDate(new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01");
  });

  it("counts history neutrally", () => {
    expect(historyCountLabel(1)).toBe("1 month of history");
    expect(historyCountLabel(14)).toBe("14 months of history");
  });

  it("finds the latest recorded month", () => {
    expect(latestRecordedMonth([])).toBeNull();
    expect(latestRecordedMonth([row(CURRENT, 2025, 12, 1), row(ISA, 2026, 2, 1)])).toBe("2026-02");
  });
});

describe("buildSnapshotHistory", () => {
  it("has no stage without records", () => {
    const h = buildSnapshotHistory(accounts, [], "2026-11");
    expect(h.stage).toBe("none");
    expect(h.recordedMonths).toBe(0);
    expect(h.latestRecorded).toBeNull();
  });

  it("one recorded month is the single stage, even when the current month is carried", () => {
    const h = buildSnapshotHistory(accounts, [row(CURRENT, 2026, 10, 1000)], "2026-11");
    expect(h.stage).toBe("single");
    expect(h.series.map((p) => p.month)).toEqual(["2026-10", "2026-11"]);
    expect(h.series[1]?.allCarried).toBe(true);
    expect(h.latestRecorded?.month).toBe("2026-10");
  });

  it("two recorded months give deltas between them, not against a carried month", () => {
    const h = buildSnapshotHistory(
      accounts,
      [row(CURRENT, 2026, 9, 1000), row(CURRENT, 2026, 10, 1400)],
      "2026-11",
    );
    expect(h.stage).toBe("pair");
    expect(h.previousRecorded?.month).toBe("2026-09");
    expect(h.latestRecorded?.month).toBe("2026-10");
    expect(h.accountChanges).toEqual([
      expect.objectContaining({ accountId: CURRENT, previous: 1000, current: 1400, change: 400 }),
    ]);
  });

  it("a falling mortgage balance is a negative change, and net worth rises by the same amount", () => {
    const h = buildSnapshotHistory(
      historyOnly,
      [
        row(CURRENT, 2026, 8, 1000),
        row(MORTGAGE, 2026, 8, -181_000),
        row(CURRENT, 2026, 9, 1000),
        row(MORTGAGE, 2026, 9, -180_500),
        row(CURRENT, 2026, 10, 1000),
        // Stored with the wrong sign: still read as the amount owed.
        row(MORTGAGE, 2026, 10, 180_000),
      ],
      "2026-10",
    );
    expect(h.stage).toBe("trend");
    const mortgage = h.accountChanges.find((c) => c.accountId === MORTGAGE);
    expect(mortgage).toMatchObject({ isLiability: true, previous: 180_500, current: 180_000 });
    expect(mortgage?.change).toBe(-500);
    // The effect on net worth: a debt that falls raises net worth.
    expect(mortgage?.effect).toBe(500);
  });

  it("a growing card balance is a positive change for the account and lowers net worth", () => {
    const CARD = "a0000000-0000-4000-8000-000000000005";
    const withCard = [
      ...historyOnly,
      { id: CARD, name: "Card", type: "Credit Card", balance: -450 },
    ];
    const h = buildSnapshotHistory(
      withCard,
      [row(CARD, 2026, 9, -300), row(CARD, 2026, 10, -450)],
      "2026-10",
    );
    expect(h.accountChanges[0]).toMatchObject({ accountId: CARD, change: 150, effect: -150 });
  });

  it("lists what you own first, then what you owe, each by name", () => {
    const ids = ["c1", "c2", "c3", "c4"].map((n) => `a0000000-0000-4000-8000-0000000000${n}`);
    const [card, savings, loan, current] = ids as [string, string, string, string];
    const mixed = [
      { id: card, name: "Amex", type: "Credit Card", balance: -300 },
      { id: savings, name: "Savings", type: "Saving", balance: 5000 },
      { id: loan, name: "Car loan", type: "Loan", balance: -8000 },
      { id: current, name: "Current account", type: "Current", balance: 1000 },
    ];
    const h = buildSnapshotHistory(
      mixed,
      ids.flatMap((id, i) => [row(id, 2026, 9, (i + 1) * 100), row(id, 2026, 10, (i + 1) * 110)]),
      "2026-10",
    );
    expect(h.accountChanges.map((c) => c.name)).toEqual([
      "Current account",
      "Savings",
      "Amex",
      "Car loan",
    ]);
  });

  it("labels a confirmed figure Confirmed and a calculated one Calculated", () => {
    expect(historySourceLabel("confirmed")).toBe("Confirmed");
    expect(historySourceLabel("calculated")).toBe("Calculated");
    expect(historySourceLabel(null)).toBeUndefined();
  });
});

describe("buildSnapshotHistory with saved balances", () => {
  it("ends the current month on the saved balances, so it matches net worth, and keeps it not recorded", () => {
    // Recorded October values differ from today's saved balances; ISA and the joint account
    // have no history at all.
    const h = buildSnapshotHistory(
      accounts,
      [row(CURRENT, 2026, 10, 1000), row(MORTGAGE, 2026, 10, -181_000)],
      "2026-11",
    );
    expect(h.latest?.month).toBe("2026-11");
    expect(h.latest?.allCarried).toBe(true);
    expect(h.latest?.netWorth).toBe(1500 + 20_000 - 180_000 + 900);
    expect(h.latestRecorded?.month).toBe("2026-10");
    expect(h.latestRecorded?.netWorth).toBe(1000 - 181_000);
  });

  it("a recorded current month keeps its recorded value", () => {
    const h = buildSnapshotHistory(
      [{ id: CURRENT, name: "Current account", type: "Current", balance: 1500 }],
      [row(CURRENT, 2026, 10, 1000), row(CURRENT, 2026, 11, 1500)],
      "2026-11",
    );
    expect(h.latest).toMatchObject({ month: "2026-11", netWorth: 1500, allCarried: false });
  });
});

describe("toChartPoints", () => {
  it("draws recorded months solid and bridges carried months with a dashed series", () => {
    const h = buildSnapshotHistory(
      historyOnly,
      [row(CURRENT, 2026, 6, 1000), row(CURRENT, 2026, 7, 1100), row(CURRENT, 2026, 9, 1300)],
      "2026-09",
    );
    const points = toChartPoints(h.series);
    expect(points.map((p) => p.recorded)).toEqual([1000, 1100, null, 1300]);
    expect(points.map((p) => p.carried)).toEqual([null, 1100, 1100, 1300]);
  });
});

describe("toLinePoints", () => {
  it("dashes the last segment when the end month is carried", () => {
    const points = toLinePoints([
      { month: "2026-09", value: 100, carried: false },
      { month: "2026-10", value: 200, carried: false },
      { month: "2026-11", value: 250, carried: true },
    ]);
    expect(points.map((p) => p.recorded)).toEqual([100, 200, null]);
    expect(points.map((p) => p.carried)).toEqual([null, 200, 250]);
    expect(points.map((p) => p.label)).toEqual(["Sep 26", "Oct 26", "Nov 26"]);
  });
});

const gbp = (v: number) => `£${v.toLocaleString("en-GB")}`;

describe("changeSinceSentence", () => {
  it("words the change from first to last point the same up or down", () => {
    const up = [
      { month: "2026-05", value: 200_000 },
      { month: "2026-11", value: 215_000 },
    ];
    expect(changeSinceSentence(up, gbp)).toBe("Up £15,000 since May 2026.");
    expect(changeSinceSentence([...up].reverse(), gbp)).toBe("Down £15,000 since November 2026.");
    expect(
      changeSinceSentence(
        [
          { month: "2026-05", value: 10 },
          { month: "2026-06", value: 10.2 },
        ],
        gbp,
      ),
    ).toBe("No change since May 2026.");
    expect(changeSinceSentence(up.slice(0, 1), gbp)).toBe("");
  });
});

describe("projectFromSnapshot", () => {
  it("projects the saved surplus forward and returns nothing when it is unknown", () => {
    const p = projectFromSnapshot({ month: "2026-11", netWorth: 1000 }, 250, 2);
    expect(p.map((x) => [x.month, x.projected])).toEqual([
      ["2026-11", 1000],
      ["2026-12", 1250],
      ["2027-01", 1500],
    ]);
    expect(projectFromSnapshot({ month: "2026-11", netWorth: 1000 }, null)).toEqual([]);
  });
});

describe("net worth choices", () => {
  const LOAN = "a0000000-0000-4000-8000-000000000005";
  const withLoan = [
    ...accounts,
    { id: LOAN, name: "Student loan", type: "Student Loan", balance: -25_000 },
  ];
  const BOTH_ON = { countProperty: true, countStudentLoan: true, countPension: true };
  const BOTH_OFF = { countProperty: false, countStudentLoan: false, countPension: true };

  it("the history's current month follows the choices", () => {
    const latest = (basis: typeof BOTH_ON) =>
      historyFor(withLoan, [row(CURRENT, 2026, 10, 1000)], "2026-11", basis).latest?.netWorth;
    // 1,500 + 20,000 + 900, less the mortgage and the loan as each choice says.
    expect(latest(DEFAULT_NET_WORTH_BASIS)).toBe(22_400 - 180_000);
    expect(latest(BOTH_ON)).toBe(22_400 - 180_000 - 25_000);
    expect(latest(BOTH_OFF)).toBe(22_400);
  });
});

describe("recordedMonthSet", () => {
  const A = "A0000000-0000-4000-8000-00000000000A";
  const B = "b0000000-0000-4000-8000-00000000000b";
  it("lists the months with a value for the given accounts, matching ids in any case", () => {
    const set = recordedMonthSet(
      [
        { accountId: A.toLowerCase(), year: 2026, month: 9, value: 10 },
        { account_id: A, year: 2026, month: 3, value: 0 },
        // Another account's month is not counted, nor a row with no value.
        { accountId: B, year: 2026, month: 8, value: 5 },
        { accountId: A, year: 2026, month: 7, value: null },
      ],
      [A],
    );
    expect([...set].sort()).toEqual(["2026-03", "2026-09"]);
  });
});

describe("latestUnrecordedMonth", () => {
  it("is the starting month when it has nothing recorded", () => {
    expect(latestUnrecordedMonth(new Set(["2026-09"]), "2026-10", "2000-01")).toBe("2026-10");
  });
  it("steps back over recorded months, across a year", () => {
    const recorded = new Set(["2026-02", "2026-01", "2025-12"]);
    expect(latestUnrecordedMonth(recorded, "2026-02", "2000-01")).toBe("2025-11");
  });
  it("stops at the earliest month: at it, and the starting month when every month is recorded", () => {
    expect(latestUnrecordedMonth(new Set(["2000-02"]), "2000-02", "2000-01")).toBe("2000-01");
    expect(latestUnrecordedMonth(new Set(["2000-02", "2000-01"]), "2000-02", "2000-01")).toBe(
      "2000-02",
    );
  });
});
