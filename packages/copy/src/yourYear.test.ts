import { YOUR_YEAR_PARTS } from "@flump/api-contract";
import { compareRecordedMonths, selectNetWorthSeries } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  YOUR_YEAR,
  YOUR_YEAR_PART_COPY,
  wholeAmountsFit,
  yearBarAmounts,
  yearBarNote,
  yearChangeLabel,
  yearChartSummary,
  yearComparedLine,
  yearName,
  yearsSummary,
} from "./yourYear.js";

const series = (months: ReadonlyArray<string>, through: string) =>
  selectNetWorthSeries(
    [{ id: "s", name: "Savings", type: "Saving" }],
    months.map((m, i) => ({
      accountId: "s",
      year: Number(m.slice(0, 4)),
      month: Number(m.slice(5)),
      value: 100 * (i + 1),
    })),
    { countProperty: true, countStudentLoan: false, countPension: false },
    { through },
  );
const year = (n: number, isCurrent = false, month = `${n}-12`) => ({
  year: n,
  month,
  netWorth: 100,
  comparison: null,
  isCurrent,
});

describe("your year copy", () => {
  it("names a finished year alone and this one so far", () => {
    expect(yearName(year(2025))).toBe("2025");
    expect(yearChangeLabel(year(2026, true))).toBe("Net worth change in 2026 so far");
  });

  it("says which months are compared, or what is needed for a change", () => {
    const [from, , to] = series(["2024-12", "2025-02"], "2025-02");
    if (!from || !to) {
      throw new Error("two months expected");
    }
    const compared = { ...year(2025), comparison: compareRecordedMonths(from, to) };
    expect(yearComparedLine(compared, "Property is left out.")).toBe(
      "December 2024 to February 2025. Property is left out.",
    );
    expect(yearComparedLine(year(2025), "")).toBe(YOUR_YEAR.noChangePrompt);
  });

  it("explains the dots only when a month has no check-in", () => {
    expect(yearChartSummary({ series: series(["2025-01", "2025-02"], "2025-02") }, "2026-04")).toBe(
      "Your net worth each month, January 2025 to February 2025.",
    );
    const carried = { series: series(["2025-01"], "2025-03") };
    // January recorded, February and March carried, in a year that is over.
    expect(yearChartSummary(carried, "2026-04")).toBe(
      "Your net worth each month, January 2025 to March 2025. Filled dots mark months with a check-in. The open dot is a month with no check-in.",
    );
    expect(yearChartSummary({ series: carried.series.slice(0, 2) }, "2025-02")).toBe(
      "Your net worth each month, January 2025 to February 2025. The open dot is this month's saved balances, not yet recorded.",
    );
    expect(yearChartSummary({ series: [] }, "2025-02")).toBe("");
  });

  it("says a year still running is not over", () => {
    expect(yearsSummary([year(2024), year(2026, true, "2026-10")])).toBe(
      "Your net worth in the last month recorded each year, 2024 to 2026. 2026 is up to October 2026.",
    );
    expect(yearsSummary([year(2024), year(2025)])).toBe(
      "Your net worth in the last month recorded each year, 2024 to 2025.",
    );
    expect(yearsSummary([])).toBe("");
  });

  it("writes a bar's amount whole or short, and the month this year's bar stops at", () => {
    // "£312,400" is 8 characters, so 8 * 8 + 4 = 68; "£312.4k" is 7, so 60.
    expect(yearBarAmounts([900, 312_400], 68)).toEqual(["£900", "£312,400"]);
    expect(yearBarAmounts([900, 312_400], 67)).toEqual(["£900", "£312.4k"]);
    expect(yearBarAmounts([900, 312_400], 59)).toBeNull();
    // A million pounds needs more: "£1,312,400" is 10 characters, 84.
    expect(yearBarAmounts([1_312_400], 83)).toEqual(["£1.3m"]);
    // The year is under the amount: "2026" needs 36 even where the amount is "£5".
    expect(yearBarAmounts([5], 36)).toEqual(["£5"]);
    expect(yearBarAmounts([5], 35)).toBeNull();
    // "£312,400" is 8 characters: 68, as above.
    expect(wholeAmountsFit([900, 312_400], 68)).toBe(true);
    expect(wholeAmountsFit([900, 312_400], 67)).toBe(false);
    expect(yearBarNote({ month: "2026-02", isCurrent: true })).toBe("to Feb");
    expect(yearBarNote({ month: "2025-12", isCurrent: false })).toBe("");
  });

  it("names every part, and never grades or praises a year", () => {
    expect(Object.keys(YOUR_YEAR_PART_COPY)).toEqual([...YOUR_YEAR_PARTS]);
    const words = JSON.stringify([YOUR_YEAR, YOUR_YEAR_PART_COPY]);
    expect(words).not.toMatch(/best|worst|well done|great|missed|grew|lost|behind|on track/i);
  });
});
