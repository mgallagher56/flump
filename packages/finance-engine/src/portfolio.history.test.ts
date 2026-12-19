import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_NET_WORTH_BASIS } from "./net-worth-basis.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import { selectNetWorthSeries } from "./snapshots.js";
import type { SnapshotRow } from "./snapshots.js";

const seriesOf = (accounts: Array<RawAccount>, details: Array<RawAccountDetail>) =>
  selectNetWorthSeries(accounts, details as Array<SnapshotRow>, DEFAULT_NET_WORTH_BASIS);

const current = (balance: number, id = "cur"): RawAccount => ({
  id,
  name: "Current",
  type: "Current",
  balance,
});
const saving = (balance: number, id = "sav"): RawAccount => ({
  id,
  name: "Saving",
  type: "Saving",
  balance,
});

describe("E23 D22: current figure and history", () => {
  it("a PATCHed balance wins over the latest history row", () => {
    const accounts = [saving(5000)];
    const details = [
      { accountId: "sav", year: 2026, month: 1, value: 1000 },
      { accountId: "sav", year: 2026, month: 2, value: 2000 },
    ];
    const snapshot = new PortfolioSnapshot(accounts, details);
    expect(snapshot.getLatestBalance("sav")).toBe(5000);
    expect(snapshot.getTotalNetWorth(DEFAULT_NET_WORTH_BASIS)).toBe(5000);
    // History keeps the recorded past figures.
    expect(seriesOf(accounts, details).map((p) => p.netWorth)).toEqual([1000, 2000]);
  });

  const table: Array<{
    name: string;
    details: Array<RawAccountDetail>;
    expected: Array<{ month: string; netWorth: number }>;
  }> = [
    {
      name: "carries the last value across a gap month",
      details: [
        { accountId: "sav", year: 2026, month: 1, value: 1000 },
        { accountId: "sav", year: 2026, month: 4, value: 1600 },
      ],
      expected: [
        { month: "2026-01", netWorth: 1000 },
        { month: "2026-02", netWorth: 1000 },
        { month: "2026-03", netWorth: 1000 },
        { month: "2026-04", netWorth: 1600 },
      ],
    },
    {
      name: "carries one account forward while another has new rows, across a year boundary",
      details: [
        { accountId: "sav", year: 2025, month: 12, value: 1000 },
        { accountId: "cur", year: 2025, month: 12, value: 200 },
        { accountId: "cur", year: 2026, month: 1, value: 300 },
      ],
      expected: [
        { month: "2025-12", netWorth: 1200 },
        { month: "2026-01", netWorth: 1300 },
      ],
    },
    {
      name: "counts duplicate (account, year, month) rows once, last one wins",
      details: [
        { accountId: "sav", year: 2026, month: 1, value: 1000 },
        { accountId: "sav", year: 2026, month: 1, value: 1000 },
        { accountId: "sav", year: 2026, month: 1, value: 1100 },
      ],
      expected: [{ month: "2026-01", netWorth: 1100 }],
    },
    {
      name: "skips a row without a month",
      details: [
        { accountId: "sav", year: 2026, value: 999 } as unknown as RawAccountDetail,
        { accountId: "sav", year: 2026, month: null, value: 999 } as unknown as RawAccountDetail,
        { accountId: "sav", year: 2026, month: 13, value: 999 },
        { accountId: "sav", year: 2026, month: 2, value: 700 },
      ],
      expected: [{ month: "2026-02", netWorth: 700 }],
    },
    {
      name: "skips a row without a year instead of defaulting to 2025",
      details: [
        { accountId: "sav", month: 1, value: 999 } as unknown as RawAccountDetail,
        { accountId: "sav", year: 2026, month: 3, value: 400 },
      ],
      expected: [{ month: "2026-03", netWorth: 400 }],
    },
  ];

  it.each(table)("$name", ({ details, expected }) => {
    const history = seriesOf([saving(0), current(0)], details);
    expect(history.map((p) => ({ month: p.month, netWorth: p.netWorth }))).toEqual(expected);
  });

  it("includes property, leaves out pension and student loans by default", () => {
    const accounts: Array<RawAccount> = [
      { id: "prop", type: "Property", balance: 0 },
      { id: "pen", type: "Pension", balance: 0 },
      { id: "sl", type: "Student Loan", balance: 0 },
    ];
    const series = seriesOf(accounts, [
      { accountId: "prop", year: 2026, month: 1, value: 200_000 },
      { accountId: "pen", year: 2026, month: 1, value: 30_000 },
      { accountId: "sl", year: 2026, month: 1, value: -40_000 },
    ]);
    // 200,000 property; the 30,000 pension and the student loan are left out.
    expect(series[0]?.netWorth).toBe(200_000);
  });
});

describe("E23 D17: asset signs", () => {
  it("an overdrawn current account lowers net worth by 1500 and adds 1500 consumer debt", () => {
    const base = new PortfolioSnapshot([saving(4000)], []);
    const overdrawn = new PortfolioSnapshot([saving(4000), current(-1500)], []);

    expect(overdrawn.getTotalNetWorth(DEFAULT_NET_WORTH_BASIS)).toBe(
      base.getTotalNetWorth(DEFAULT_NET_WORTH_BASIS) - 1500,
    );
    expect(overdrawn.getTotalConsumerDebt()).toBe(1500);
    expect(overdrawn.getTotalLiabilities(DEFAULT_NET_WORTH_BASIS)).toBe(1500);
    expect(overdrawn.getTotalAssets(DEFAULT_NET_WORTH_BASIS)).toBe(4000);
    expect(overdrawn.getAccount("cur")?.nominalBalance).toBe(-1500);
  });

  it("never emits cash or savings accounts as debt items", () => {
    const snapshot = new PortfolioSnapshot(
      [
        current(-1500),
        saving(-20, "sav2"),
        saving(900),
        { id: "cc", type: "Credit Card", balance: -50 },
      ],
      [],
    );
    expect(snapshot.toDebtItems().map((d) => d.id)).toEqual(["cc"]);
    expect(snapshot.getTotalConsumerDebt()).toBe(1500 + 50);
  });

  it("liquid cash never nets an overdraft against savings", () => {
    const snapshot = new PortfolioSnapshot([saving(1000), current(-300)], []);
    expect(snapshot.getTotalLiquidCash()).toBe(1000);
    expect(snapshot.getTotalConsumerDebt()).toBe(300);
    expect(new PortfolioSnapshot([current(-300)], []).getTotalLiquidCash()).toBe(0);
  });

  it("liabilities are normalised by type whatever the stored sign", () => {
    const pos = new PortfolioSnapshot([{ id: "c", type: "Credit Card", balance: 900 }], []);
    const neg = new PortfolioSnapshot([{ id: "c", type: "Credit Card", balance: -900 }], []);
    expect(pos.getTotalNetWorth(DEFAULT_NET_WORTH_BASIS)).toBe(-900);
    expect(neg.getTotalNetWorth(DEFAULT_NET_WORTH_BASIS)).toBe(-900);
  });

  it("history keeps the real sign of an overdrawn current account", () => {
    const series = seriesOf(
      [current(0), saving(0)],
      [
        { accountId: "cur", year: 2026, month: 1, value: -1500 },
        { accountId: "sav", year: 2026, month: 1, value: 4000 },
      ],
    );
    expect(series[0]).toMatchObject({
      netWorth: 2500,
      totalAssets: 4000,
      totalLiabilities: 1500,
    });
  });
});
