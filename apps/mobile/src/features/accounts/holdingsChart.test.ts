import type { NetWorthPoint } from "@flump/finance-engine/accounts";
import { selectDebtsOverTime, selectHoldingsOverTime } from "@flump/finance-engine/net-worth";
import { debtsSection, holdingsSection } from "./holdingsChart";

const ACCOUNTS = [
  { id: "cash", type: "Current" },
  { id: "isa", type: "Saving" },
  { id: "fund", type: "Investment" },
  { id: "pension", type: "Pension" },
  { id: "card", type: "Credit Card" },
  { id: "mortgage", type: "Mortgage" },
];

function point(month: string, values: Record<string, number>, carried = false): NetWorthPoint {
  const accounts = Object.entries(values).map(([accountId, value]) => ({
    accountId,
    value,
    isLiability: accountId === "card" || accountId === "mortgage",
    carried,
  }));
  const owned = accounts.filter((a) => !a.isLiability).reduce((s, a) => s + a.value, 0);
  const owed = accounts.filter((a) => a.isLiability).reduce((s, a) => s + a.value, 0);
  return {
    month,
    netWorth: owned - owed,
    totalAssets: owned,
    totalLiabilities: owed,
    accounts,
    addedAccountIds: [],
    allCarried: carried,
  };
}

const values = { cash: 1000, isa: 2000, fund: 500, pension: 9000, card: 400, mortgage: 100_000 };
const SERIES = [point("2026-10", values), point("2026-11", values, true)];

describe("holdingsSection", () => {
  it("folds four groups into the two largest, largest first, and Everything else, in web's colours", () => {
    const { chart } = holdingsSection(selectHoldingsOverTime(SERIES, ACCOUNTS), "2026-11");
    // November: pensions 9,000 and savings 2,000 are the largest two; cash 1,000 and
    // investments 500 fold into Everything else, 1,500.
    expect(chart.series).toEqual([
      { key: "pensions", name: "Pensions", color: "chart.series6" },
      { key: "savings", name: "Savings", color: "chart.wealth" },
      { key: "rest", name: "Everything else", color: "chart.series8" },
    ]);
    expect(chart.months).toEqual([
      { month: "2026-10", carried: false, values: { savings: 2000, pensions: 9000, rest: 1500 } },
      { month: "2026-11", carried: true, values: { savings: 2000, pensions: 9000, rest: 1500 } },
    ]);
  });

  it("draws each group in its own colour when three fit, cash violet", () => {
    const three = [point("2026-11", { cash: 1000, isa: 2000, pension: 9000 })];
    const { chart } = holdingsSection(selectHoldingsOverTime(three, ACCOUNTS), "2026-11");
    expect(chart.series.map((s) => [s.key, s.color])).toEqual([
      ["pensions", "chart.series6"],
      ["savings", "chart.wealth"],
      ["cash", "chart.series4"],
    ]);
  });

  it("lists each month's every group with its share, then the total", () => {
    const { months, total } = holdingsSection(selectHoldingsOverTime(SERIES, ACCOUNTS), "2026-11");
    // 1,000 + 2,000 + 500 + 9,000 = 12,500 owned; pensions 9,000 is 72%.
    expect(months[1]?.caption).toBe("November 2026, Carried forward");
    expect(months[1]?.rows.find((r) => r.id === "pensions")).toEqual({
      id: "pensions",
      label: "Pensions",
      figure: "£9,000",
      note: "72%",
    });
    expect(months[1]?.total).toEqual({ label: "What you own", figure: "£12,500" });
    expect(total?.label).toBe("What you own in November 2026:");
    expect(total?.figure).toBe("£12,500");
  });
});

describe("debtsSection", () => {
  it("draws debts apricot and mortgages in primary, with the months' totals", () => {
    const section = debtsSection(selectDebtsOverTime(SERIES, ACCOUNTS), "2026-11");
    expect(section.chart.series).toEqual([
      { key: "mortgages", name: "Mortgages", color: "chart.primary" },
      { key: "debts", name: "Debts", color: "chart.debt" },
    ]);
    // 400 + 100,000 = 100,400 owed.
    expect(section.months[0]?.total).toEqual({ label: "What you owe", figure: "£100,400" });
    expect(section.months[0]?.caption).toBe("October 2026, Recorded");
  });
});
