import { describe, expect, it } from "vite-plus/test";
import { selectSavedNetWorthSeries } from "./check-in.js";
import { DEFAULT_NET_WORTH_BASIS } from "./net-worth-basis.js";
import {
  formatSnapshotHistoryCsv,
  SNAPSHOT_CSV_HELD_BEFORE_NOTE,
  SNAPSHOT_CSV_NOTE,
  snapshotCsvSavedNote,
  snapshotCsvFileName,
} from "./snapshot-csv.js";
import type { NetWorthPoint } from "./snapshots.js";

const SAVER = "a0000000-0000-4000-8000-000000000001";
const CARD = "a0000000-0000-4000-8000-000000000002";
const CURRENT = "a0000000-0000-4000-8000-000000000003";

const point = (
  month: string,
  netWorth: number,
  accounts: NetWorthPoint["accounts"],
  allCarried = false,
): NetWorthPoint => ({
  month,
  netWorth,
  totalAssets: 0,
  totalLiabilities: 0,
  accounts,
  addedAccountIds: [],
  allCarried,
});

const lines = (csv: string): Array<string> => csv.split("\r\n");

describe("formatSnapshotHistoryCsv", () => {
  it("lays out one row per account, one column per month, and a net worth row", () => {
    const series = [
      point("2026-10", 900, [
        { accountId: SAVER, value: 1000, isLiability: false, carried: false },
        { accountId: CARD, value: 100, isLiability: true, carried: false },
      ]),
      point("2026-11", 1150.5, [
        { accountId: SAVER, value: 1200.5, isLiability: false, carried: false },
        { accountId: CARD, value: 50, isLiability: true, carried: false },
      ]),
    ];
    const csv = formatSnapshotHistoryCsv(series, [
      { id: SAVER, name: "Easy saver", type: "Saving" },
      { id: CARD, name: "Credit card", type: "Credit Card" },
    ]);
    // What is owed is negative: October 1000 - 100 = 900, November 1200.50 - 50 = 1150.50,
    // so each column's account rows add up to its net worth row.
    expect(lines(csv)).toEqual([
      "Account,Group,October 2026,November 2026",
      "Easy saver,Savings,1000.00,1200.50",
      "Credit card,Debts,-100.00,-50.00",
      "Net worth,,900.00,1150.50",
      "",
      SNAPSHOT_CSV_NOTE,
    ]);
  });

  it("leaves a carried month blank for the account but keeps the net worth row", () => {
    const series = [
      point("2026-09", 500, [{ accountId: SAVER, value: 500, isLiability: false, carried: false }]),
      point(
        "2026-10",
        500,
        [{ accountId: SAVER, value: 500, isLiability: false, carried: true }],
        true,
      ),
    ];
    const csv = formatSnapshotHistoryCsv(series, [{ id: SAVER, name: "Saver", type: "Saving" }]);
    expect(lines(csv)[1]).toBe("Saver,Savings,500.00,");
    expect(lines(csv)[2]).toBe("Net worth,,500.00,500.00");
  });

  it("lists what you own before what you owe, each by name", () => {
    const series = [
      point("2026-11", 0, [
        { accountId: CARD, value: 10, isLiability: true, carried: false },
        { accountId: SAVER, value: 5, isLiability: false, carried: false },
        { accountId: CURRENT, value: 5, isLiability: false, carried: false },
      ]),
    ];
    const csv = formatSnapshotHistoryCsv(series, [
      { id: SAVER, name: "Zeta saver", type: "Saving" },
      { id: CURRENT, name: "Alpha current", type: "Current" },
      { id: CARD, name: "Aardvark card", type: "Credit Card" },
    ]);
    expect(
      lines(csv)
        .slice(1, 4)
        .map((l) => l.split(",")[0]),
    ).toEqual(["Alpha current", "Zeta saver", "Aardvark card"]);
  });

  it("neutralises formulas and quotes commas in account names", () => {
    const series = [
      point("2026-11", 1, [
        { accountId: SAVER, value: 1, isLiability: false, carried: false },
        { accountId: CURRENT, value: 0, isLiability: false, carried: false },
      ]),
    ];
    const csv = formatSnapshotHistoryCsv(series, [
      { id: SAVER, name: '=HYPERLINK("http://x","y")', type: "Saving" },
      { id: CURRENT, name: "Bills, joint", type: "Current" },
    ]);
    expect(csv).toContain('"\'=HYPERLINK(""http://x"",""y"")",Savings,1.00');
    expect(csv).toContain('"Bills, joint",Cash,0.00');
  });

  it("names an account it cannot match 'Account' and never writes -0.00", () => {
    const series = [
      point("2026-11", 0, [{ accountId: CARD, value: 0, isLiability: true, carried: false }]),
    ];
    const csv = formatSnapshotHistoryCsv(series, []);
    expect(lines(csv)[1]).toBe("Account,Other,0.00");
    expect(lines(csv)[2]).toBe("Net worth,,0.00");
  });

  it("ends with the note that explains blank cells", () => {
    const csv = formatSnapshotHistoryCsv(
      [point("2026-11", 1, [{ accountId: SAVER, value: 1, isLiability: false, carried: false }])],
      [],
    );
    expect(lines(csv).at(-1)).toBe(
      "A blank cell means no balance was recorded that month. Net worth carries the last recorded balance forward.",
    );
  });

  it("gives the header row only for an empty history", () => {
    expect(formatSnapshotHistoryCsv([], [])).toBe("Account,Group");
  });

  it("rounds amounts to the penny", () => {
    const series = [
      point("2026-11", 10.005, [
        { accountId: SAVER, value: 10.004, isLiability: false, carried: false },
      ]),
    ];
    // 10.004 rounds down to 10.00; the net worth 10.005 rounds half up to 10.01.
    const csv = formatSnapshotHistoryCsv(series, [{ id: SAVER, name: "S", type: "Saving" }]);
    expect(lines(csv)[1]).toBe("S,Savings,10.00");
    expect(lines(csv)[2]).toBe("Net worth,,10.01");
  });

  it("matches the series the history page charts, joint share and all", () => {
    // A joint saver at a 50% share: the recorded 2,000 counts as 1,000, as on every other page.
    const accounts = [
      { id: SAVER, name: "Joint saver", type: "Saving", ownership: "joint", sharePercent: 50 },
    ];
    const series = selectSavedNetWorthSeries(
      accounts,
      [{ accountId: SAVER, year: 2026, month: 11, value: 2000 }],
      "2026-11",
      DEFAULT_NET_WORTH_BASIS,
    );
    const csv = formatSnapshotHistoryCsv(series, accounts);
    expect(lines(csv)[1]).toBe("Joint saver,Savings,1000.00");
    expect(lines(csv)[2]).toBe("Net worth,,1000.00");
  });
});

const one = (accountId: string, value: number, isLiability = false) => [
  point("2026-11", value, [{ accountId, value, isLiability, carried: false }]),
];

describe("formatSnapshotHistoryCsv edges", () => {
  it("labels every group", () => {
    const types = [
      ["Current", "Cash"],
      ["Saving", "Savings"],
      ["Investment", "Investments"],
      ["Pension", "Pensions"],
      ["Loan", "Debts"],
      ["Mortgage", "Mortgages"],
      ["Property", "Property"],
      ["Student Loan", "Student loans"],
      ["something new", "Other"],
    ] as const;
    for (const [type, label] of types) {
      const csv = formatSnapshotHistoryCsv(one(SAVER, 1), [{ id: SAVER, name: "A", type }]);
      expect(lines(csv)[1]).toBe(`A,${label},1.00`);
    }
  });

  it("matches account ids whatever their case, and skips accounts with no id", () => {
    const csv = formatSnapshotHistoryCsv(one(SAVER, 1), [
      { id: null, name: "No id", type: "Current" },
      { id: SAVER.toUpperCase(), name: "Saver", type: "Saving" },
    ]);
    expect(lines(csv)[1]).toBe("Saver,Savings,1.00");
  });

  it("calls a missing name 'Account'", () => {
    const csv = formatSnapshotHistoryCsv(one(SAVER, 1), [{ id: SAVER, type: "Saving" }]);
    expect(lines(csv)[1]).toBe("Account,Savings,1.00");
  });

  it("calls a blank name 'Account'", () => {
    const csv = formatSnapshotHistoryCsv(one(SAVER, 1), [
      { id: SAVER, name: "   ", type: "Saving" },
    ]);
    expect(lines(csv)[1]).toBe("Account,Savings,1.00");
  });

  it("writes 0.00, not -0.00, for an amount under half a penny below zero", () => {
    // -0.004 rounds to -0, which toFixed would print as "-0.00".
    const csv = formatSnapshotHistoryCsv(one(SAVER, -0.004), [
      { id: SAVER, name: "S", type: "Current" },
    ]);
    expect(lines(csv)[1]).toBe("S,Cash,0.00");
  });

  it("refuses an amount that is not a finite number", () => {
    expect(() =>
      formatSnapshotHistoryCsv(one(SAVER, Number.NaN), [{ id: SAVER, name: "S", type: "Saving" }]),
    ).toThrow("CSV amount must be a finite number");
  });

  it("keeps a month key it cannot name as it is", () => {
    const series = [
      point("2026-13", 1, [{ accountId: SAVER, value: 1, isLiability: false, carried: false }]),
    ];
    expect(lines(formatSnapshotHistoryCsv(series, []))[0]).toBe("Account,Group,2026-13");
  });
});

describe("the current month's saved balances", () => {
  const accounts = [
    { id: SAVER, name: "Saver", type: "Saving", balance: 1300 },
    { id: CURRENT, name: "New current", type: "Current", balance: 200 },
  ];
  // October is recorded for the saver only; November (the current month) has no rows, so the
  // series shows each account's saved balance there (D22): 1,300 + 200 = 1,500.
  const series = selectSavedNetWorthSeries(
    accounts,
    [{ accountId: SAVER, year: 2026, month: 10, value: 1000 }],
    "2026-11",
    DEFAULT_NET_WORTH_BASIS,
  );

  it("shows them in the current month's column and says so, as the page's open dot does", () => {
    expect(lines(formatSnapshotHistoryCsv(series, accounts, "2026-11"))).toEqual([
      "Account,Group,October 2026,November 2026",
      "New current,Cash,,200.00",
      "Saver,Savings,1000.00,1300.00",
      "Net worth,,1000.00,1500.00",
      "",
      SNAPSHOT_CSV_NOTE,
      snapshotCsvSavedNote("November 2026"),
    ]);
  });

  it("leaves them blank, with no second note, when no current month is given", () => {
    const out = lines(formatSnapshotHistoryCsv(series, accounts));
    expect(out[2]).toBe("Saver,Savings,1000.00,");
    expect(out).not.toContain(snapshotCsvSavedNote("November 2026"));
  });

  it("adds the second note when only some of the current month is recorded", () => {
    const partly = selectSavedNetWorthSeries(
      accounts,
      [{ accountId: SAVER, year: 2026, month: 11, value: 1250 }],
      "2026-11",
      DEFAULT_NET_WORTH_BASIS,
    );
    // The saver is recorded at 1,250; the current account shows its saved 200.
    const out = lines(formatSnapshotHistoryCsv(partly, accounts, "2026-11"));
    expect(out.slice(1, 3)).toEqual(["New current,Cash,200.00", "Saver,Savings,1250.00"]);
    expect(out.at(-1)).toBe(snapshotCsvSavedNote("November 2026"));
  });

  it("treats an empty or unreadable saved balance as not set", () => {
    const blank = [
      { id: SAVER, name: "Saver", type: "Saving", balance: "" },
      { id: CURRENT, name: "Current", type: "Current", balance: "n/a" },
    ];
    const s2 = selectSavedNetWorthSeries(
      blank,
      [
        { accountId: SAVER, year: 2026, month: 10, value: 10 },
        { accountId: CURRENT, year: 2026, month: 10, value: 5 },
      ],
      "2026-11",
      DEFAULT_NET_WORTH_BASIS,
    );
    const out = lines(formatSnapshotHistoryCsv(s2, blank, "2026-11"));
    expect(out.slice(1, 3)).toEqual(["Current,Cash,5.00,", "Saver,Savings,10.00,"]);
  });

  it("adds no second note for a gap in an earlier month", () => {
    const saved = [{ id: SAVER, name: "Saver", type: "Saving", balance: 30 }];
    // October is carried (a gap), November is recorded: only the gap is carried.
    const gap = selectSavedNetWorthSeries(
      saved,
      [
        { accountId: SAVER, year: 2026, month: 9, value: 10 },
        { accountId: SAVER, year: 2026, month: 11, value: 30 },
      ],
      "2026-11",
      DEFAULT_NET_WORTH_BASIS,
    );
    const out = lines(formatSnapshotHistoryCsv(gap, saved, "2026-11"));
    expect(out[1]).toBe("Saver,Savings,10.00,,30.00");
    expect(out.at(-1)).toBe(SNAPSHOT_CSV_NOTE);
  });

  it("leaves the current month blank for an account it has no details for", () => {
    // The series knows the account; the list passed to the CSV does not.
    expect(lines(formatSnapshotHistoryCsv(series, [], "2026-11"))[2]).toBe("Account,Other,,");
  });

  it("names the month in the second note", () => {
    expect(snapshotCsvSavedNote("November 2026")).toBe(
      "The November 2026 column shows your saved balances where none is recorded yet.",
    );
  });

  it("leaves an account with no saved balance blank in the current month, with no second note", () => {
    const noBalance = [{ id: SAVER, name: "Saver", type: "Saving" }];
    const carriedOnly = selectSavedNetWorthSeries(
      noBalance,
      [{ accountId: SAVER, year: 2026, month: 10, value: 1000 }],
      "2026-11",
      DEFAULT_NET_WORTH_BASIS,
    );
    // November carries October's 1,000 (not a saved balance), so the cell stays blank.
    const out = lines(formatSnapshotHistoryCsv(carriedOnly, noBalance, "2026-11"));
    expect(out[1]).toBe("Saver,Savings,1000.00,");
    expect(out[2]).toBe("Net worth,,1000.00,1000.00");
    expect(out.at(-1)).toBe(SNAPSHOT_CSV_NOTE);
  });

  it("leaves the months before an account held already was added blank, and says how they count", () => {
    const held = [
      { id: CURRENT, name: "Current", type: "Current", balance: 100 },
      { id: SAVER, name: "Saver", type: "Saving", balance: 1000, heldBefore: true },
    ];
    const series = selectSavedNetWorthSeries(
      held,
      [
        { accountId: CURRENT, year: 2026, month: 10, value: 100 },
        { accountId: CURRENT, year: 2026, month: 11, value: 100 },
        { accountId: SAVER, year: 2026, month: 11, value: 1000 },
      ],
      "2026-11",
      DEFAULT_NET_WORTH_BASIS,
    );
    const out = lines(formatSnapshotHistoryCsv(series, held, "2026-11"));
    expect(out[2]).toBe("Saver,Savings,,1000.00");
    expect(out[3]).toBe("Net worth,,1100.00,1100.00");
    expect(out.slice(-2)).toEqual([SNAPSHOT_CSV_NOTE, SNAPSHOT_CSV_HELD_BEFORE_NOTE]);
  });

  it("adds no second note when the current month is fully recorded", () => {
    const recorded = selectSavedNetWorthSeries(
      accounts.slice(0, 1),
      [{ accountId: SAVER, year: 2026, month: 11, value: 1250 }],
      "2026-11",
      DEFAULT_NET_WORTH_BASIS,
    );
    const out = lines(formatSnapshotHistoryCsv(recorded, accounts, "2026-11"));
    expect(out[1]).toBe("Saver,Savings,1250.00");
    expect(out.at(-1)).toBe(SNAPSHOT_CSV_NOTE);
  });
});

describe("snapshotCsvFileName", () => {
  it("names the file by the London date", () => {
    expect(snapshotCsvFileName("2026-12-04")).toBe("flump-net-worth-history-2026-12-04.csv");
  });
});
