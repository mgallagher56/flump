import { HOME_CHART_SOURCES, HOME_CHART_TYPES, newHomeChart } from "@flump/api-contract";
import type { HomeChart, HomeChartType } from "@flump/api-contract";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import type { HomeChartData } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { describe, expect, it } from "vite-plus/test";
import {
  changeInWords,
  HOME_CHART_AREAS,
  HOME_CHART_EMPTY,
  HOME_CHARTS,
  homeChartPartName,
  homeChartSpan,
  homeChartWords,
  stepName,
} from "./homeCharts.js";

const example = exampleHomeCharts();

const wordsOf = (
  type: HomeChartType,
  change: Partial<HomeChart> = {},
  data: HomeChartData = example,
) => {
  const chart = { ...newHomeChart(type, type), ...change };
  const words = homeChartWords(chart, selectHomeChart(chart, data));
  if (!words) {
    throw new Error(`${type} has no words`);
  }
  return words;
};

describe("homeChartWords", () => {
  it.each([
    ["pie", "Housing takes 33% of your monthly money in"],
    ["line", "Investments are up £2,300 since December 2025"],
    ["bar", "Take-home pay of £2,469 in December"],
    ["steps", "Net worth is up £12,391 since December 2025"],
    ["ownAndOwe", "You own £2,200 more and owe £970 less"],
    ["blocks", "£105,920 is yours once your mortgage is taken off"],
    ["goalMarks", "£12,480 saved beside your 4 goals"],
    ["thenAndNow", "Stocks and shares ISA: £2,300 more since December 2025"],
    ["inAndOut", "£172 left over a month until March 2027"],
    ["datesAhead", "5 dates in the next 18 months"],
    ["taxSteps", "Your pay reaches into the 20% tax band"],
    ["paySplit", "You keep £2,469 of £3,200 a month"],
    ["billMonths", "£2,160 of bills due in the next 12 months"],
    ["debtPath", "Your cards and loans reach £0 in August 2029"],
    ["retirementIncome", "£29,200 a year at 68 in today's prices"],
    ["pensionPath", "Your pots could come to £185,000 to £531,000 by 67"],
    ["homePath", "£91,800 of your home is yours now"],
    ["allowances", "ISA allowance: £1,350 of £20,000 used"],
    ["invoiceMonths", "£1,180 is waiting to be paid"],
  ] as const)("says what the %s chart shows", (type, title) => {
    expect(wordsOf(type).title).toBe(title);
  });

  it.each(
    HOME_CHART_TYPES.flatMap((type) =>
      HOME_CHART_SOURCES[type].map((source) => [type, source] as const),
    ),
  )("gives %s of %s a table whose rows match its columns", (type, source) => {
    const chart = { ...newHomeChart(type, type), source };
    const words = homeChartWords(chart, selectHomeChart(chart, example));
    if (!words) {
      expect(selectHomeChart(chart, example).kind).toBe("empty");
      return;
    }
    expect(words.table.rows.length).toBeGreaterThan(0);
    for (const { cells } of words.table.rows) {
      expect(cells).toHaveLength(words.table.columns.length);
    }
  });

  it("marks tax and take-home pay as unverified, and the year ahead as an estimate", () => {
    expect(wordsOf("bar").badge).toBe("unverified");
    expect(wordsOf("taxSteps").badge).toBe("unverified");
    expect(wordsOf("inAndOut")).toMatchObject({
      badge: "estimate",
      foot: "The scale does not start at £0.",
    });
    expect(wordsOf("bar", { source: "netWorth" }).badge).toBeNull();
  });

  it("names what is left out, by group and by single account", () => {
    expect(wordsOf("ownAndOwe").note).toContain("Property and mortgages are left out.");
    expect(wordsOf("ownAndOwe", { leftOut: ["loan"] }).note).toContain("Car loan is left out.");
    expect(wordsOf("ownAndOwe", { leftOut: [] }).note).not.toContain("left out");
  });

  it("does not call part of the budget the whole of it", () => {
    const pie = wordsOf("pie", { leftOut: ["housing"] });
    expect(pie.title).toMatch(/of the parts shown$/);
    expect(pie.note).toMatch(
      /^This shares out £[\d,]+ of your monthly money out\. Housing is left out\./,
    );
  });

  it("names what net worth does not count", () => {
    const data = { ...example, netWorthLeftOut: ["pension"] as const };
    for (const [type, source] of [
      ["steps", "accounts"],
      ["ownAndOwe", "accounts"],
      ["blocks", "accounts"],
      ["pie", "accounts"],
      ["line", "netWorth"],
      ["line", "accounts"],
      ["thenAndNow", "accounts"],
      ["bar", "netWorth"],
    ] as const) {
      expect(wordsOf(type, { source }, data).note).toMatch(/pension/i);
      expect(wordsOf(type, { source }).note).not.toMatch(/pension/i);
    }
  });

  it("speaks of a single account as one thing, whatever its name", () => {
    const account = example.accounts.find(({ name }) => name === "Easy access savings");
    const leftOut = [account?.id ?? ""];
    for (const type of ["blocks", "thenAndNow", "steps"] as const) {
      expect(wordsOf(type, { leftOut }).note).toContain("Easy access savings is left out.");
    }
    expect(wordsOf("pie", { leftOut: ["other"] }).note).toContain("Other costs are left out.");
  });

  it("warns about the scale only when it does not start at £0", () => {
    const chart = newHomeChart("inAndOut", "i");
    const figures = selectHomeChart(chart, example);
    if (figures.kind !== "inAndOut") {
      throw new Error("Nothing was drawn");
    }
    const ended = { month: "2027-12", moneyIn: 0, moneyOut: 0, leftOver: 0 };
    const months = [...figures.months, ended];
    expect(homeChartWords(chart, { ...figures, months })?.foot).toBeNull();
  });

  it("says what each estimate rests on, and its target where there is one", () => {
    const { workedOut } = example;
    if (!workedOut || workedOut.debtPath.kind === "empty" || workedOut.homePath.kind === "empty") {
      throw new Error("The example household has every chart");
    }
    expect(wordsOf("debtPath").note).toBe(
      "This assumes you keep paying £235 a month and borrow nothing more. It uses a rate of 24.9% once a 0% deal ends, where you have not saved one.",
    );
    const debtPath = {
      ...workedOut.debtPath,
      assumedRate: null,
      paymentsEstimated: true,
      leavesOutOverdraft: true,
    };
    expect(
      wordsOf("debtPath", {}, { ...example, workedOut: { ...workedOut, debtPath } }).note,
    ).toBe(
      "This assumes you keep paying £235 a month and borrow nothing more. A payment you have not saved is estimated. Your overdraft is not counted.",
    );
    expect(wordsOf("retirementIncome").note).toMatch(/^Your target is £32,000 a year\./);
    expect(wordsOf("homePath").note).not.toContain("whole home");
    const homePath = { ...workedOut.homePath, isJoint: true };
    expect(
      wordsOf("homePath", {}, { ...example, workedOut: { ...workedOut, homePath } }).note,
    ).toContain("The amounts are for the whole home, not your share.");
  });

  it("says what is waiting outside the months shown, and what was paid when nothing is", () => {
    expect(wordsOf("invoiceMonths").note).not.toContain("outside");
    const early = { status: "issued", issueDate: "2025-10-01", subtotal: 90, total: 90 } as const;
    const paid = { ...early, status: "paid", issueDate: "2026-12-01" } as const;
    expect(
      wordsOf("invoiceMonths", {}, exampleHomeCharts({ invoices: [early, paid] })).note,
    ).toContain("£90 of it was sent outside these months.");
    expect(wordsOf("invoiceMonths", {}, exampleHomeCharts({ invoices: [paid] })).title).toBe(
      "£90 paid in the last 6 months",
    );
  });

  it("does not call part of net worth the whole of it", () => {
    expect(wordsOf("steps", { leftOut: ["property"] }).title).toMatch(/^The parts shown are up/);
  });

  it("has no words while there is nothing to draw, and says what is missing", () => {
    const chart = newHomeChart("goalMarks", "goals");
    const figures = selectHomeChart(chart, exampleHomeCharts({ goals: [] }));
    expect(homeChartWords(chart, figures)).toBeNull();
    expect(figures.kind === "empty" && HOME_CHART_EMPTY[figures.need]).toBe(
      "Add a savings goal with an amount to draw this chart.",
    );
  });
});

describe("the table of a Line chart", () => {
  it("lists every kind of account counted, with or without a line", () => {
    const all = { ...newHomeChart("line", "a"), leftOut: [] };
    const figures = selectHomeChart(all, exampleHomeCharts());
    const { note, table } = homeChartWords(all, figures) ?? {};
    expect(figures.kind === "line" && figures.lines).toHaveLength(3);
    expect(table?.columns).toHaveLength(7);
    expect(note).toContain("3 smaller kinds are only in the table.");
  });
});

describe("the words for one figure", () => {
  it("says more or less owed in words, never with a sign", () => {
    expect(changeInWords(-970, true)).toBe("£970 less owed");
    expect(changeInWords(830, true)).toBe("£830 more owed");
    expect(changeInWords(-380, false)).toBe("£380 less");
    expect(changeInWords(0.2, false)).toBe("No change");
    expect(stepName("debts", 970)).toBe("Less owed");
    expect(stepName("mortgages", -100)).toBe("More mortgage owed");
  });

  it("names each span and part", () => {
    expect([12, 6, 18, 0].map(homeChartSpan)).toEqual(["1 year", "6 months", "18 months", "All"]);
    const part = { key: "savings", name: null, amount: null, owed: false };
    expect(homeChartPartName("inAndOut", "budget", part)).toBe("Count savings as money out");
    expect(homeChartPartName("pie", "budget", part)).toBe("Savings");
    expect(homeChartPartName("datesAhead", "dates", { ...part, key: "zeroPercent" })).toBe(
      "Card 0% deals",
    );
  });
});

describe("the picker", () => {
  it("lists every kind of chart once", () => {
    const listed = HOME_CHART_AREAS.flatMap(({ types }) => types);
    expect(listed).toHaveLength(HOME_CHART_TYPES.length);
    expect(new Set(listed)).toEqual(new Set(HOME_CHART_TYPES));
  });

  it("names the chart in its menu and says where a moved one went", () => {
    expect(HOME_CHARTS.menu("Pie")).toBe("Options for Pie");
    expect(HOME_CHARTS.moved("Pie", 2, 3)).toBe("Pie is now 2 of 3");
    expect([2, 1, 0].map((left) => HOME_CHARTS.taken("Pie", left))).toEqual([
      "Pie is off Home. 2 charts are left.",
      "Pie is off Home. 1 chart is left.",
      "Pie is off Home. No charts are left.",
    ]);
  });
});
