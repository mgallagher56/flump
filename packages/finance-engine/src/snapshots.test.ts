import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_NET_WORTH_BASIS } from "./net-worth-basis.js";
import type { NetWorthBasis } from "./net-worth-basis.js";
import { buildFinancialPicture } from "./picture/build.js";
import { profileFactsFromProfile } from "./picture/input.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount } from "./portfolio.js";
import { selectAccountDeltas, selectMonthDeltas, selectNetWorthSeries } from "./snapshots.js";
import type { SelectNetWorthSeriesOptions, SnapshotAccount, SnapshotRow } from "./snapshots.js";

/** The value, or a clear test failure when it is missing. */
function defined<T>(value: T | null | undefined): T {
  if (value === undefined || value === null) {
    throw new Error(`expected a value, got ${String(value)}`);
  }
  return value;
}

/** The series under today's default basis (student loans not counted). */
const seriesOf = (
  a: ReadonlyArray<SnapshotAccount>,
  r: ReadonlyArray<SnapshotRow>,
  o?: SelectNetWorthSeriesOptions,
) => selectNetWorthSeries(a, r, DEFAULT_NET_WORTH_BASIS, o);

const accounts = [
  { id: "cash", type: "Current" },
  { id: "debt", type: "Credit Card" },
  { id: "mort", type: "Mortgage" },
  { id: "loan", type: "Student Loan" },
];
const row = (accountId: string, year: number, month: number, value: number): SnapshotRow => ({
  accountId,
  year,
  month,
  value,
});

describe("selectNetWorthSeries (E30)", () => {
  it("returns nothing without rows", () => {
    expect(seriesOf(accounts, [])).toEqual([]);
  });

  it("carries the last known value forward at read time and flags it", () => {
    const series = seriesOf(accounts, [
      row("cash", 2026, 1, 1000),
      row("debt", 2026, 1, 200),
      row("cash", 2026, 3, 1500), // February has no rows at all
    ]);
    expect(series.map((p) => p.month)).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(series.map((p) => p.netWorth)).toEqual([800, 800, 1300]);
    expect(defined(series[1]).allCarried).toBe(true);
    expect(defined(series[1]).accounts.every((a) => a.carried)).toBe(true);
    const march = defined(series[2]);
    expect(march.allCarried).toBe(false);
    expect(march.accounts.find((a) => a.accountId === "cash")?.carried).toBe(false);
    expect(march.accounts.find((a) => a.accountId === "debt")?.carried).toBe(true);
  });

  it("contributes nothing before an account's first row", () => {
    const series = seriesOf(accounts, [row("cash", 2026, 1, 100), row("mort", 2026, 2, 5000)]);
    expect(series.map((p) => p.netWorth)).toEqual([100, -4900]);
  });

  it("counts an account held before it was added at its first value in every earlier month", () => {
    // £4,000 of cash since January and a £500 card. In March a mortgage already owed is added at
    // £5,000, and paid down to £4,800 in April.
    const series = seriesOf(
      accounts.map((a) => (a.id === "mort" ? { ...a, heldBefore: true } : a)),
      [
        row("cash", 2026, 1, 4000),
        row("mort", 2026, 4, -4800),
        row("mort", 2026, 3, -5000),
        row("debt", 2026, 3, 500),
      ],
    );
    // January and February: 4,000 - 5,000. March: the £500 card is new. April: 200 less owed.
    expect(series.map((p) => p.netWorth)).toEqual([-1000, -1000, -1500, -1300]);
    expect(series.map((p) => p.addedAccountIds)).toEqual([[], [], ["debt"], []]);
    const mortgage = series.map((p) => p.accounts.find((a) => a.accountId === "mort"));
    expect(mortgage.map((a) => [a?.value, a?.carried, a?.beforeFirstRecord ?? false])).toEqual([
      [5000, true, true],
      [5000, true, true],
      [5000, false, false],
      [4800, false, false],
    ]);
    // A month with no row of its own is still a carried month.
    expect(series.map((p) => p.allCarried)).toEqual([false, true, false, false]);
  });

  it("counts an account held before it was added, and never recorded, at its saved balance", () => {
    const held = [
      { id: "cash", type: "Current" },
      { id: "save", type: "Saving", heldBefore: true },
    ];
    const rows = [row("cash", 2026, 1, 100)];
    const series = seriesOf(held, rows, {
      through: "2026-02",
      currentBalances: new Map([
        ["cash", 100],
        ["save", 40],
      ]),
    });
    expect(series.map((p) => p.netWorth)).toEqual([140, 140]);
    expect(series.map((p) => p.addedAccountIds)).toEqual([[], []]);
    // From recorded rows alone there is no value to count.
    expect(seriesOf(held, rows, { through: "2026-02" }).map((p) => p.netWorth)).toEqual([100, 100]);
  });

  it("never starts the series before the first recorded month", () => {
    const series = seriesOf(
      [{ id: "save", type: "Saving", heldBefore: true }],
      [row("save", 2026, 3, 40)],
    );
    expect(series.map((p) => [p.month, p.netWorth])).toEqual([["2026-03", 40]]);
  });

  it("counts a joint account held before it was added at the person's share", () => {
    const joint = { id: "save", type: "Saving", ownership: "joint", sharePercent: 25 };
    const series = seriesOf(
      [
        { id: "cash", type: "Current" },
        { ...joint, heldBefore: true },
      ],
      [row("cash", 2026, 1, 100), row("save", 2026, 2, 400)],
    );
    // 25% of £400 is £100 in both months.
    expect(series.map((p) => p.netWorth)).toEqual([200, 200]);
  });

  it("extends to a later month with carried values when asked", () => {
    const series = seriesOf(accounts, [row("cash", 2026, 1, 100)], {
      through: "2026-03",
    });
    expect(series.map((p) => p.month)).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(series.map((p) => p.accounts[0]?.carried)).toEqual([false, true, true]);
  });

  it("marks accounts first appearing after the first month", () => {
    const series = seriesOf(accounts, [row("cash", 2026, 1, 100), row("debt", 2026, 2, 50)]);
    expect(series.map((p) => p.addedAccountIds)).toEqual([[], ["debt"]]);
  });

  it("keeps the real sign of an overdrawn asset and never uses abs on assets", () => {
    const series = seriesOf(accounts, [row("cash", 2026, 1, -250)]);
    expect(series[0]).toMatchObject({ netWorth: -250, totalAssets: 0, totalLiabilities: 250 });
  });

  it("treats liabilities as positive amounts owed whatever sign was stored", () => {
    const a = seriesOf(accounts, [row("debt", 2026, 1, 300)]);
    const b = seriesOf(accounts, [row("debt", 2026, 1, -300)]);
    expect(a[0]?.netWorth).toBe(-300);
    expect(b[0]?.netWorth).toBe(-300);
  });

  it("excludes student loans and ignores unknown accounts and invalid rows", () => {
    const series = seriesOf(accounts, [
      row("loan", 2026, 1, 40_000),
      row("ghost", 2026, 1, 999),
      row("cash", 2026, 13, 5),
      row("cash", 2026, 1, Number.NaN),
      row("cash", 2026, 1, 10),
    ]);
    expect(series).toHaveLength(1);
    expect(series[0]?.netWorth).toBe(10);
  });

  it("lets the last duplicate row win", () => {
    const series = seriesOf(accounts, [row("cash", 2026, 1, 1), row("cash", 2026, 1, 2)]);
    expect(series[0]?.netWorth).toBe(2);
  });

  it("carries a liability forward as an amount owed across months", () => {
    // Jan: cash 1000 - debt 200 - mortgage 90000 = -89200. Feb: cash 1100, debt 200 and the
    // mortgage 89900 carry or update: 1100 - 200 - 89900 = -89000.
    const rows = [
      row("cash", 2026, 1, 1000),
      row("debt", 2026, 1, 200),
      row("mort", 2026, 1, 90_000),
      row("cash", 2026, 2, 1100),
      row("mort", 2026, 2, 89_900),
    ];
    expect(seriesOf(accounts, rows).map((p) => p.netWorth)).toEqual([-89_200, -89_000]);
  });
});

describe("deltas (E30): current minus previous", () => {
  const series = seriesOf(accounts, [
    row("cash", 2026, 1, 1000),
    row("cash", 2026, 2, 1400),
    row("cash", 2026, 3, 900),
  ]);

  it("uses one sign convention for rises and falls", () => {
    expect(selectMonthDeltas(series).map((d) => d.netWorthChange)).toEqual([400, -500]);
  });

  it("names both months and splits assets and liabilities", () => {
    const s = seriesOf(accounts, [
      row("cash", 2026, 1, 100),
      row("debt", 2026, 1, 50),
      row("cash", 2026, 2, 100),
      row("debt", 2026, 2, 30),
    ]);
    expect(selectMonthDeltas(s)).toEqual([
      {
        month: "2026-02",
        previousMonth: "2026-01",
        netWorthChange: 20,
        assetsChange: 0,
        liabilitiesChange: -20,
      },
    ]);
  });

  it("has no delta for a single point", () => {
    expect(selectMonthDeltas(series.slice(0, 1))).toEqual([]);
  });

  it("gives the same per-account change for a liability stored negative or positive", () => {
    for (const sign of [1, -1]) {
      const s = seriesOf(accounts, [
        row("mort", 2026, 1, sign * 100_000),
        row("mort", 2026, 2, sign * 99_000),
      ]);
      expect(selectAccountDeltas(defined(s[0]), defined(s[1]))).toEqual([
        { accountId: "mort", change: -1000, current: 99_000, previous: 100_000 },
      ]);
    }
  });

  it("gives per-account changes on recorded values", () => {
    const s = seriesOf(accounts, [row("mort", 2026, 1, 100_000), row("mort", 2026, 2, 99_000)]);
    expect(selectAccountDeltas(defined(s[0]), defined(s[1]))).toEqual([
      { accountId: "mort", change: -1000, current: 99_000, previous: 100_000 },
    ]);
  });
});

describe("selectNetWorthSeries currentBalances (the current month equals the picture)", () => {
  const saved: Array<RawAccount> = [
    { id: "cash", name: "Current", type: "Current", balance: 1500 },
    { id: "mort", name: "Mortgage", type: "Mortgage", balance: 180_000 },
    { id: "home", name: "Home", type: "Property", balance: 300_000 },
    // No history at all: only the saved balance.
    { id: "isa", name: "ISA", type: "Investment", balance: 4000 },
    { id: "loan", name: "Student loan", type: "Student Loan", balance: 20_000 },
  ];
  const balances = new Map(saved.map((a) => [String(a.id), Number(a.balance)]));
  const earlier = [
    row("cash", 2026, 9, 900),
    row("mort", 2026, 9, 181_000),
    row("home", 2026, 9, 290_000),
    row("loan", 2026, 9, 20_500),
  ];
  const bases: Array<NetWorthBasis> = [
    { countProperty: true, countStudentLoan: false, countPension: true },
    { countProperty: true, countStudentLoan: true, countPension: true },
    { countProperty: false, countStudentLoan: false, countPension: true },
    { countProperty: false, countStudentLoan: true, countPension: true },
  ];
  const pictureNetWorth = (b: NetWorthBasis) =>
    buildFinancialPicture(
      {
        profile: profileFactsFromProfile(null),
        netWorthBasis: b,
        accounts: saved,
        details: [],
        budget: [],
      },
      { asOf: new Date("2026-11-14T00:00:00Z") },
    ).netWorth.netWorth;

  it.each(bases)("not recorded this month: the last point is the picture (%o)", (b) => {
    const s = selectNetWorthSeries(saved, earlier, b, {
      through: "2026-11",
      currentBalances: balances,
    });
    const last = defined(s[s.length - 1]);
    expect(last.month).toBe("2026-11");
    expect(last.netWorth).toBe(pictureNetWorth(b));
    expect(last.allCarried).toBe(true);
    expect(last.addedAccountIds).toContain("isa");
    // The month in between still carries the recorded values.
    expect(s[1]?.netWorth).toBe(s[0]?.netWorth);
  });

  it.each(bases)("recorded this month: rows win, the rest use saved balances (%o)", (b) => {
    const rows = [
      ...earlier,
      row("cash", 2026, 11, 1500),
      row("mort", 2026, 11, 180_000),
      row("home", 2026, 11, 300_000),
    ];
    const s = selectNetWorthSeries(saved, rows, b, {
      through: "2026-11",
      currentBalances: balances,
    });
    const last = defined(s[s.length - 1]);
    expect(last.netWorth).toBe(pictureNetWorth(b));
    expect(last.allCarried).toBe(false);
    expect(last.accounts.find((a) => a.accountId === "isa")?.carried).toBe(true);
  });

  it("without currentBalances the last point carries the last recorded values, as before", () => {
    const s = selectNetWorthSeries(saved, earlier, DEFAULT_NET_WORTH_BASIS, { through: "2026-11" });
    expect(s[s.length - 1]?.netWorth).toBe(900 - 181_000 + 290_000);
  });

  it("ignores currentBalances when through is before the last recorded month", () => {
    const s = selectNetWorthSeries(saved, earlier, DEFAULT_NET_WORTH_BASIS, {
      through: "2026-01",
      currentBalances: balances,
    });
    expect(s.map((p) => p.netWorth)).toEqual([900 - 181_000 + 290_000]);
  });
});

describe("selectNetWorthSeries counts only the user's share of a joint account (E34)", () => {
  // A 50% joint savings account, a joint home and joint mortgage at 50%, and a sole current account.
  const saved: Array<RawAccount> = [
    { id: "cash", name: "Current", type: "Current", balance: 2000 },
    {
      id: "joint",
      name: "Joint saver",
      type: "Saving",
      balance: 10_000,
      ownership: "joint",
      sharePercent: 50,
    },
    { id: "home", name: "Home", type: "Property", balance: 300_000, ownership: "joint" },
    {
      id: "mort",
      name: "Mortgage",
      type: "Mortgage",
      balance: 200_000,
      ownership: "joint",
      sharePercent: 50,
    },
  ];
  const earlier = [
    row("cash", 2026, 9, 1800),
    row("joint", 2026, 9, 9000),
    row("home", 2026, 9, 290_000),
    row("mort", 2026, 9, -201_000),
  ];
  const balances = new Map(saved.map((a) => [String(a.id), Number(a.balance)]));
  const asOf = { asOf: new Date("2026-11-14T00:00:00Z") };
  const dashboard = (b: NetWorthBasis) =>
    buildFinancialPicture(
      {
        profile: profileFactsFromProfile(null),
        netWorthBasis: b,
        accounts: saved,
        details: [],
        budget: [],
      },
      asOf,
    ).netWorth.netWorth;

  it("scales recorded months by the share", () => {
    const s = seriesOf(saved, earlier);
    expect(s[0]?.netWorth).toBe(1800 + 4500 + 145_000 - 100_500);
    expect(s[0]?.accounts.find((a) => a.accountId === "joint")?.value).toBe(4500);
    expect(s[0]?.accounts.find((a) => a.accountId === "mort")?.value).toBe(100_500);
  });

  it.each([
    { countProperty: true, countStudentLoan: false, countPension: true },
    { countProperty: false, countStudentLoan: false, countPension: true },
  ])("the last History point equals the dashboard net worth (%o)", (b) => {
    const s = selectNetWorthSeries(saved, earlier, b, {
      through: "2026-11",
      currentBalances: balances,
    });
    const last = defined(s[s.length - 1]);
    expect(last.netWorth).toBe(dashboard(b));
    expect(last.netWorth).toBe(new PortfolioSnapshot(saved, []).getTotalNetWorth(b));
  });

  it("leaves accounts without ownership fields at their full value", () => {
    const plain = saved.map(({ id, type }) => ({ id, type }));
    expect(seriesOf(plain, earlier)[0]?.netWorth).toBe(1800 + 9000 + 290_000 - 201_000);
  });
});
