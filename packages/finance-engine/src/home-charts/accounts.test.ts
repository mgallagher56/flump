import { describe, expect, it } from "vite-plus/test";
import { selectNetWorth } from "../picture/selectors/portfolio-totals.js";
import { PortfolioSnapshot } from "../portfolio.js";
import { chartData, chartProfile, drawn, recorded } from "./home-charts.fixtures.js";
import { selectHomeChart } from "./index.js";
import type { HomeChartChoice, HomeChartKind } from "./index.js";

const chart = <K extends HomeChartKind>(type: K, choice: Partial<HomeChartChoice> = {}) => ({
  type,
  source: "accounts",
  leftOut: [],
  months: 12,
  ...choice,
});

describe("a pie of what is owned", () => {
  it("shares out what is owned by kind and leaves out what is owed", () => {
    const pie = drawn(selectHomeChart(chart("pie"), chartData()), "pie");
    // 4,300 + 8,200 + 240,000 = 252,500. The overdrawn current account is owed, so it has no slice.
    expect(pie.total).toBe(252_500);
    expect(pie.of).toBe("owned");
    // 4,300 / 252,500 = 1.7%, 8,200 / 252,500 = 3.2%, 240,000 / 252,500 = 95.0%.
    expect(pie.slices.map(({ key, amount, share }) => [key, amount, share])).toEqual([
      ["savings", 4300, "2%"],
      ["investments", 8200, "3%"],
      ["property", 240_000, "95%"],
    ]);
    expect(pie.largest.key).toBe("property");
    expect(pie.slices[0]?.start).toBe(0);
    expect(pie.slices[1]?.start).toBe(pie.slices[0]?.end);
    expect(pie.slices.at(-1)?.end).toBe(1);
  });

  it("takes out a kind and one account, and still offers both", () => {
    const pie = drawn(
      selectHomeChart(chart("pie", { leftOut: ["property", "isa"] }), chartData()),
      "pie",
    );
    expect(pie.slices.map(({ key }) => key)).toEqual(["savings"]);
    expect(pie.parts.map(({ key }) => key)).toEqual(["savings", "investments", "property"]);
  });

  it("says when everything is left out, and when there is nothing owned", () => {
    const leftOut = ["savings", "investments", "property"];
    expect(selectHomeChart(chart("pie", { leftOut }), chartData())).toMatchObject({
      kind: "empty",
      need: "leftOut",
    });
    expect(selectHomeChart(chart("pie"), chartData({ accounts: [] }))).toEqual({
      kind: "empty",
      need: "accounts",
      parts: [],
    });
  });
});

describe("lines over time", () => {
  it("draws the three largest kinds, largest first, and keeps the rest for the table", () => {
    const line = drawn(selectHomeChart(chart("line"), chartData()), "line");
    expect(line.months).toHaveLength(13);
    expect(line.months[0]).toEqual({ month: "2025-12", carried: false });
    // Debts now: the card's 1,850 and the overdraft's 150 make 2,000.
    expect(line.lines.map(({ key, owed, change }) => [key, owed, change])).toEqual([
      ["property", false, 6000],
      ["mortgages", true, -3000],
      ["investments", false, 2300],
    ]);
    expect(line.others.map(({ key }) => key)).toEqual(["savings", "debts", "cash"]);
  });

  it("counts an overdrawn current account with the debts", () => {
    const line = drawn(
      selectHomeChart(
        chart("line", { leftOut: ["property", "mortgages", "investments", "savings"] }),
        chartData(),
      ),
      "line",
    );
    const debts = line.lines.find(({ key }) => key === "debts");
    expect(debts?.values.at(0)).toBe(1000);
    expect(debts?.values.at(6)).toBe(1400);
    expect(debts?.values.at(-1)).toBe(2000);
    expect(line.lines.find(({ key }) => key === "cash")?.values.at(-1)).toBe(0);
  });

  it("starts at the first month with a balance in the span", () => {
    // Six months back from December is June, when only the card was recorded.
    const six = drawn(selectHomeChart(chart("line", { months: 6 }), chartData()), "line");
    expect(six.months.map(({ month }) => month)).toEqual([
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    const late = chartData({
      accountDetails: [recorded("saver", "2024-01", 100), recorded("saver", "2026-10", 4000)],
    });
    const covered = (months: number) =>
      drawn(selectHomeChart(chart("line", { months }), late), "line").months.map((m) => m.month);
    expect(covered(6)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(covered(0)).toHaveLength(36);
  });

  it("follows net worth itself", () => {
    const line = drawn(selectHomeChart(chart("line", { source: "netWorth" }), chartData()), "line");
    // Then: 234,000 + 5,900 + 4,000 + 2,000 - 151,000 - 1,000 = 93,900.
    // Now: 240,000 + 8,200 + 4,300 - 148,000 - 1,850 - 150 = 102,500.
    expect(line.lines).toHaveLength(1);
    expect(line.lines[0]?.values.at(0)).toBe(93_900);
    expect(line.lines[0]?.values.at(-1)).toBe(102_500);
    expect(line.lines[0]?.change).toBe(8600);
  });

  it.each(["accounts", "netWorth"])("needs three months of %s", (source) => {
    const since = (month: string) =>
      selectHomeChart(
        chart("line", { source }),
        chartData({ accountDetails: [recorded("saver", month, 4300)] }),
      );
    expect(since("2026-10").kind).toBe("line");
    expect(since("2026-11")).toMatchObject({
      kind: "empty",
      need: "threeMonths",
    });
    expect(selectHomeChart(chart("line", { source }), chartData({ accountDetails: [] }))).toEqual({
      kind: "empty",
      need: "threeMonths",
      parts: [],
    });
  });

  it("says when every line is left out", () => {
    const leftOut = ["home", "mortgage", "isa", "saver", "current", "card"];
    expect(selectHomeChart(chart("line", { leftOut }), chartData())).toMatchObject({
      kind: "empty",
      need: "leftOut",
    });
  });
});

describe("what moved net worth", () => {
  it("carries each step on from the one before and ends at the change", () => {
    const steps = drawn(selectHomeChart(chart("steps"), chartData()), "steps");
    // Cash 2,000 to 0. Debts 1,000 to 2,000, so 1,000 less net worth.
    expect(steps.steps).toEqual([
      { key: "cash", effect: -2000, from: 0, to: -2000 },
      { key: "savings", effect: 300, from: -2000, to: -1700 },
      { key: "investments", effect: 2300, from: -1700, to: 600 },
      { key: "property", effect: 6000, from: 600, to: 6600 },
      { key: "debts", effect: -1000, from: 6600, to: 5600 },
      { key: "mortgages", effect: 3000, from: 5600, to: 8600 },
    ]);
    expect(steps.change).toBe(8600);
    expect([steps.fromMonth, steps.toMonth]).toEqual(["2025-12", "2026-12"]);
    expect(steps.accountsChanged).toBe(false);
  });

  it("says when an account came or went", () => {
    const added = chartData({
      accountDetails: [recorded("saver", "2025-12", 4000), recorded("isa", "2026-03", 100)],
    });
    expect(drawn(selectHomeChart(chart("steps"), added), "steps").accountsChanged).toBe(true);
  });

  it("has no step for a kind that stayed the same", () => {
    const same = chartData({ accountDetails: [recorded("saver", "2025-12", 4300)] });
    const only = { leftOut: ["home", "mortgage", "isa", "current", "card"] };
    const steps = drawn(selectHomeChart(chart("steps", only), same), "steps");
    expect(steps.steps).toEqual([]);
    expect(steps.change).toBe(0);
  });

  it("says what is missing", () => {
    expect(selectHomeChart(chart("steps"), chartData({ accountDetails: [] }))).toMatchObject({
      need: "months",
    });
    const leftOut = ["cash", "savings", "investments", "property", "debts", "mortgages"];
    expect(selectHomeChart(chart("steps", { leftOut }), chartData())).toMatchObject({
      need: "leftOut",
    });
  });
});

describe("own and owe", () => {
  it("adds up what is owned and owed each month", () => {
    const both = drawn(
      selectHomeChart(chart("ownAndOwe", { leftOut: ["property", "mortgages"] }), chartData()),
      "ownAndOwe",
    );
    // Then: 5,900 + 4,000 + 2,000 = 11,900 owned, 1,000 owed. Now: 12,500 owned, 2,000 owed.
    expect(both.months.at(0)).toEqual({ month: "2025-12", carried: false, own: 11_900, owe: 1000 });
    expect(both.months.at(-1)).toMatchObject({ month: "2026-12", own: 12_500, owe: 2000 });
    expect(both.ownChange).toBe(600);
    expect(both.oweChange).toBe(1000);
  });

  it("says what is missing", () => {
    const twoMonths = [recorded("saver", "2026-11", 4000)];
    expect(
      selectHomeChart(chart("ownAndOwe"), chartData({ accountDetails: twoMonths })),
    ).toMatchObject({ need: "threeMonths" });
    const leftOut = ["cash", "savings", "investments", "property", "debts", "mortgages"];
    expect(selectHomeChart(chart("ownAndOwe", { leftOut }), chartData())).toMatchObject({
      need: "leftOut",
    });
  });
});

describe("parts that have since gone", () => {
  // The card owed 900 in December 2025 and owes nothing now.
  const paidOff = chartData({
    accountDetails: [
      recorded("saver", "2025-12", 4000),
      recorded("card", "2025-12", 900),
      recorded("card", "2026-06", 0),
    ],
    accounts: [
      { id: "saver", name: "Easy access", type: "Saving", balance: 4300 },
      { id: "card", name: "Card", type: "Credit Card", balance: 0 },
    ],
  });

  it("still names a kind of account that is now £0, so it can be put back", () => {
    const figures = drawn(
      selectHomeChart(chart("ownAndOwe", { leftOut: ["debts"] }), paidOff),
      "ownAndOwe",
    );
    expect(figures.months.every(({ owe }) => owe === 0)).toBe(true);
    expect(figures.parts.map(({ key, amount }) => [key, amount])).toEqual([
      ["savings", 4300],
      ["debts", 0],
    ]);
  });

  it("still names a single account that is now £0", () => {
    const { parts } = selectHomeChart(chart("thenAndNow", { leftOut: ["card"] }), paidOff);
    expect(parts.map(({ key, amount }) => [key, amount])).toContainEqual(["card", 0]);
  });
});

describe("accounts with a balance on one date only", () => {
  it("have no line in then and now, and are counted", () => {
    const data = chartData({
      accounts: [
        { id: "saver", name: "Saver", type: "Saving", balance: 4300 },
        { id: "new", name: "New ISA", type: "Saving", balance: 9000 },
      ],
      closedAccounts: [{ id: "old", name: "Old ISA", type: "Saving", closedOn: "2026-08-14" }],
      accountDetails: [
        recorded("saver", "2025-12", 4000),
        recorded("old", "2025-12", 7000),
        recorded("new", "2026-11", 9000),
      ],
    });
    const figures = drawn(selectHomeChart(chart("thenAndNow"), data), "thenAndNow");
    expect(figures.pairs.map(({ name }) => name)).toEqual(["Saver"]);
    expect([figures.atOneEnd, figures.notDrawn]).toEqual([2, 0]);
  });
});

describe("accounts not counted in net worth", () => {
  // Pensions are counted only when the person says so.
  const data = chartData({
    accounts: [
      { id: "saver", name: "Saver", type: "Saving", balance: 4300 },
      { id: "sipp", name: "SIPP", type: "Pension", balance: 50_000 },
    ],
    accountDetails: [recorded("saver", "2025-12", 4000)],
  });

  it.each(["steps", "ownAndOwe", "blocks", "line", "thenAndNow"] as const)(
    "are named beside %s",
    (type) => {
      expect(selectHomeChart(chart(type), data)).toMatchObject({
        kind: type,
        notCounted: ["pension"],
      });
    },
  );

  it("are the reason when there is nothing else", () => {
    const only = chartData({
      accounts: [{ id: "sipp", name: "SIPP", type: "Pension", balance: 50_000 }],
      accountDetails: [],
    });
    expect(selectHomeChart(chart("blocks"), only)).toMatchObject({ need: "notCounted" });
  });

  it("are named beside net worth over time", () => {
    expect(selectHomeChart(chart("line", { source: "netWorth" }), data)).toMatchObject({
      notCounted: ["pension"],
    });
  });
});

const savers = (count: number) =>
  chartData({
    accounts: Array.from({ length: count }, (_, i) => ({
      id: `s${i + 1}`,
      name: `Saver ${i + 1}`,
      type: "Saving",
      balance: (i + 1) * 10,
    })),
  });

describe("blocks", () => {
  it("takes mortgages off property and gives each other account a block", () => {
    const blocks = drawn(selectHomeChart(chart("blocks", { months: null }), chartData()), "blocks");
    // 240,000 - 148,000 = 92,000, and 92,000 + 8,200 + 4,300 = 104,500.
    expect(blocks.blocks.map(({ key, name, amount }) => [key, name, amount])).toEqual([
      ["home", null, 92_000],
      ["isa", "Shares ISA", 8200],
      ["saver", "Easy access", 4300],
    ]);
    expect(blocks.total).toBe(104_500);
    expect(blocks.lessMortgage).toBe(true);
    for (const { width, height, amount } of blocks.blocks) {
      expect(width * height).toBeCloseTo(amount / 104_500, 10);
    }
  });

  it("counts the whole home once the mortgage is left out", () => {
    const blocks = drawn(
      selectHomeChart(chart("blocks", { leftOut: ["mortgage"] }), chartData()),
      "blocks",
    );
    expect(blocks.blocks[0]?.amount).toBe(240_000);
    expect(blocks.lessMortgage).toBe(false);
  });

  it("draws no home block when more is owed on it than it is worth", () => {
    const under = chartData({
      accounts: [
        { id: "home", name: "Home", type: "Property", balance: 100 },
        { id: "mortgage", name: "Mortgage", type: "Mortgage", balance: 100 },
        { id: "saver", name: "Easy access", type: "Saving", balance: 50 },
      ],
    });
    const blocks = drawn(selectHomeChart(chart("blocks"), under), "blocks");
    expect(blocks.blocks.map(({ key }) => key)).toEqual(["saver"]);
    expect(blocks.lessMortgage).toBe(false);
  });

  it("gives seven accounts a block each and puts the smallest of eight together", () => {
    const seven = drawn(selectHomeChart(chart("blocks"), savers(7)), "blocks");
    expect(seven.blocks.map(({ key }) => key)).toEqual(["s7", "s6", "s5", "s4", "s3", "s2", "s1"]);
    const eight = drawn(selectHomeChart(chart("blocks"), savers(8)), "blocks");
    expect(eight.blocks.map(({ key, amount }) => [key, amount])).toEqual([
      ["s8", 80],
      ["s7", 70],
      ["s6", 60],
      ["s5", 50],
      ["s4", 40],
      ["s3", 30],
      // 20 + 10.
      ["rest", 30],
    ]);
  });

  it("says what is missing", () => {
    expect(selectHomeChart(chart("blocks"), chartData({ accounts: [] }))).toMatchObject({
      need: "accounts",
    });
    expect(
      selectHomeChart(chart("blocks", { leftOut: ["home", "isa", "saver"] }), chartData()),
    ).toMatchObject({ need: "leftOut" });
  });
});

describe("then and now", () => {
  it("compares six accounts at most and counts the others", () => {
    const seven = Array.from({ length: 7 }, (_, i) => `s${i + 1}`);
    const data = chartData({
      accounts: seven.map((id, i) => ({ id, name: id, type: "Saving", balance: (i + 1) * 10 })),
      accountDetails: seven.map((id) => recorded(id, "2026-01", 90)),
    });
    const pairs = drawn(selectHomeChart(chart("thenAndNow"), data), "thenAndNow");
    expect(pairs.pairs.map(({ name }) => name)).toEqual(["s7", "s6", "s5", "s4", "s3", "s2"]);
    expect(pairs.notDrawn).toBe(1);
    expect(pairs.highest).toBe(90);
  });

  it("pairs each account's balances, what is owned first", () => {
    const pairs = drawn(selectHomeChart(chart("thenAndNow"), chartData()), "thenAndNow");
    expect(
      pairs.pairs.map(({ name, owed, before, now, change }) => [name, owed, before, now, change]),
    ).toEqual([
      ["Home", false, 234_000, 240_000, 6000],
      ["Shares ISA", false, 5900, 8200, 2300],
      ["Easy access", false, 4000, 4300, 300],
      ["Mortgage", true, 151_000, 148_000, -3000],
      ["Card", true, 1000, 1850, 850],
    ]);
    expect(pairs.highest).toBe(240_000);
    // The current account went from £2,000 held to £150 overdrawn, so it is not compared.
    expect(pairs.notDrawn).toBe(1);
  });

  it("says what is missing", () => {
    expect(selectHomeChart(chart("thenAndNow"), chartData({ accountDetails: [] }))).toMatchObject({
      need: "months",
    });
    const leftOut = ["cash", "savings", "investments", "property", "debts", "mortgages"];
    expect(selectHomeChart(chart("thenAndNow", { leftOut }), chartData())).toMatchObject({
      need: "leftOut",
    });
  });
});

const POT_AND_SAVER = [
  { id: "p", name: "Pot", type: "Pension", balance: 20_000 },
  { id: "s", name: "Saver", type: "Saving", balance: 500 },
];
const owned = (includePension: boolean) =>
  drawn(
    selectHomeChart(
      chart("pie"),
      chartData({
        accounts: POT_AND_SAVER,
        profile: chartProfile({ netWorthCountsPension: includePension }),
      }),
    ),
    "pie",
  ).total;

describe("the person's own net worth choices", () => {
  it("counts a pension only for someone who counts it in net worth", () => {
    expect(owned(false)).toBe(500);
    expect(owned(true)).toBe(20_500);
  });

  it("adds up to the net worth every other page shows", () => {
    const data = chartData();
    const signed = data.balances.reduce((sum, { value, owed }) => sum + (owed ? -value : value), 0);
    const { netWorth } = selectNetWorth(
      new PortfolioSnapshot(
        [
          { id: "home", type: "Property", balance: 240_000 },
          { id: "mortgage", type: "Mortgage", balance: 148_000 },
          { id: "isa", type: "Investment", balance: 8200 },
          { id: "saver", type: "Saving", balance: 4300 },
          { id: "current", type: "Current", balance: -150 },
          { id: "card", type: "Credit Card", balance: 1850 },
        ],
        [],
      ),
      { countProperty: true, countStudentLoan: false, countPension: false },
    );
    expect(signed).toBe(102_500);
    expect(signed).toBe(netWorth);
    expect(data.series.at(-1)?.netWorth).toBe(netWorth);
  });
});

// Added in June with £5,000, beside a saver recorded since December.
const withPot = (heldBefore: boolean) =>
  chartData({
    accounts: [
      { id: "saver", name: "Easy access", type: "Saving", balance: 4300 },
      { id: "pot", name: "Old pot", type: "Saving", balance: 5000, heldBefore },
    ],
    accountDetails: [
      recorded("saver", "2025-12", 4000),
      recorded("saver", "2026-12", 4300),
      recorded("pot", "2026-06", 5000),
    ],
  });

describe("money already held when the account was added", () => {
  it("counts from the start of a chart, so it is no gain", () => {
    // 4,300 + 5,000 now, less 4,000 + 5,000 then.
    const steps = drawn(selectHomeChart(chart("steps"), withPot(true)), "steps");
    expect(steps).toMatchObject({ change: 300, accountsChanged: false });
    const pairs = drawn(selectHomeChart(chart("thenAndNow"), withPot(true)), "thenAndNow");
    expect(pairs.pairs.map(({ name, change }) => [name, change])).toEqual([
      ["Old pot", 0],
      ["Easy access", 300],
    ]);
  });

  it("is a gain, and said to be a new account, when the money was new", () => {
    // 4,300 + 5,000 now, less 4,000 then.
    const steps = drawn(selectHomeChart(chart("steps"), withPot(false)), "steps");
    expect(steps).toMatchObject({ change: 5300, accountsChanged: true });
    const pairs = drawn(selectHomeChart(chart("thenAndNow"), withPot(false)), "thenAndNow");
    expect(pairs.atOneEnd).toBe(1);
  });
});
