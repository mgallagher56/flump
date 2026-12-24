// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { selectSavedNetWorthSeries } from "./check-in.js";
import { formatFigureWorking } from "./figure-working.js";
import { selectNetWorthChange, selectNetWorthHistoryChange } from "./net-worth-change.js";

const rec = (month: string, netWorth: number) => ({ month, netWorth, allCarried: false });
const carried = (month: string, netWorth: number) => ({ month, netWorth, allCarried: true });

describe("selectNetWorthChange", () => {
  it("compares today's figure with the latest recorded month before this one, in whole pounds", () => {
    // October 1,500.60 rounds to 1,501; today 1,820.20 rounds to 1,820; 1,820 - 1,501 = 319.
    // November is the current month, so its row is not the comparison.
    const series = [rec("2026-09", 1000.4), rec("2026-10", 1500.6), rec("2026-11", 9999)];
    expect(selectNetWorthChange(1820.2, series, "2026-11")).toEqual({
      priorMonth: "2026-10",
      change: 319,
    });
  });

  it("skips a carried month and reads a fall as a negative change", () => {
    // October is carried, so September (1,000) is the comparison: 900 - 1,000 = -100.
    const series = [rec("2026-09", 1000), carried("2026-10", 1200)];
    expect(selectNetWorthChange(900, series, "2026-11")).toEqual({
      priorMonth: "2026-09",
      change: -100,
    });
  });

  it("finds the latest month in an unsorted series", () => {
    // August 50 and October 300 recorded; October is latest: 400 - 300 = 100.
    const series = [rec("2026-10", 300), rec("2026-08", 50)];
    expect(selectNetWorthChange(400, series, "2026-11")?.priorMonth).toBe("2026-10");
  });

  it("is zero, never minus zero, when the rounded figures are the same", () => {
    // 1,000.40 and 999.60 both round to 1,000.
    const result = selectNetWorthChange(1000.4, [rec("2026-10", 999.6)], "2026-11");
    expect(result?.change).toBe(0);
    expect(Object.is(result?.change, -0)).toBe(false);
  });

  it("is null with no earlier recorded month", () => {
    expect(selectNetWorthChange(500, [rec("2026-11", 400)], "2026-11")).toBeNull();
    expect(selectNetWorthChange(500, [carried("2026-10", 400)], "2026-11")).toBeNull();
    expect(selectNetWorthChange(500, [], "2026-11")).toBeNull();
  });

  it("is null when today's figure or the earlier one is unknown", () => {
    expect(selectNetWorthChange(null, [rec("2026-10", 400)], "2026-11")).toBeNull();
    expect(selectNetWorthChange(Number.NaN, [rec("2026-10", 400)], "2026-11")).toBeNull();
    expect(
      selectNetWorthChange(500, [rec("2026-10", Number.POSITIVE_INFINITY)], "2026-11"),
    ).toBeNull();
  });

  it("ignores a point whose month is not YYYY-MM", () => {
    // "2025-13" is not a month, so September (200) is the comparison: 500 - 200 = 300.
    expect(selectNetWorthChange(500, [rec("2025-13", 1), rec("2026-09", 200)], "2026-11")).toEqual({
      priorMonth: "2026-09",
      change: 300,
    });
  });

  it("keeps the last point given for a month that appears twice", () => {
    // Two October points: the later one (300) counts: 400 - 300 = 100.
    const series = [rec("2026-10", 250), rec("2026-10", 300)];
    expect(selectNetWorthChange(400, series, "2026-11")?.change).toBe(100);
  });

  it("ignores months that are almost YYYY-MM", () => {
    // Each of these sorts after September and before November, but none is a month.
    for (const month of ["2026-10-01", "2026-10 2026-10", "2026-1", "2026-00"]) {
      expect(selectNetWorthChange(500, [rec("2026-09", 200), rec(month, 1)], "2026-11")).toEqual({
        priorMonth: "2026-09",
        change: 300,
      });
    }
  });
});

const words = (...args: Parameters<typeof selectNetWorthHistoryChange>) => {
  const result = selectNetWorthHistoryChange(...args);
  return result && [result.priorMonth, result.change, formatFigureWorking(result.working).text];
};

describe("selectNetWorthHistoryChange", () => {
  it("before this month's check-in, takes the last recorded month from today's saved balances", () => {
    // 40,000 - 39,100 = 900, not September to October's 100.
    const series = [rec("2026-10", 39_000), rec("2026-11", 39_100), carried("2026-12", 40_000)];
    expect(words(series, "2026-12")).toEqual([
      "2026-11",
      900,
      "£40,000 today, from your saved balances − £39,100 in November 2026 = +£900.",
    ]);
  });

  it("with this month recorded, names both months", () => {
    // 39,100.40 rounds to 39,100 and 39,000.60 to 39,001: 99.
    expect(words([rec("2026-10", 39_000.6), rec("2026-11", 39_100.4)], "2026-11")).toEqual([
      "2026-10",
      99,
      "£39,100 in November 2026 − £39,001 in October 2026 = +£99.",
    ]);
  });

  it("reaches over a gap, into an earlier year, and says months were skipped", () => {
    const series = [rec("2025-11", 1000), carried("2025-12", 1000), carried("2026-01", 700)];
    const [month, change, text] = words(series, "2026-01") ?? [];
    expect([month, change]).toEqual(["2025-11", -300]);
    expect(text).toContain("£1,000 in November 2025");
    expect(text).toContain("Months without a recorded check-in in between are skipped.");
  });

  it("says in its working what net worth leaves out", () => {
    const series = [rec("2026-10", 100), rec("2026-11", 200)];
    expect(words(series, "2026-11", ["studentLoan"])?.[2]).toMatch(/student loan/);
  });

  it("counts a closed account's balance leaving", () => {
    // 500 + 300 in October; the 300 account closed in November: 500 - 800 = -300.
    const series = selectSavedNetWorthSeries(
      [
        { id: "a", type: "Current", balance: 500 },
        { id: "b", type: "Savings", balance: 0, closedOn: "2026-11-10" },
      ],
      [
        { accountId: "a", year: 2026, month: 10, value: 500 },
        { accountId: "b", year: 2026, month: 10, value: 300 },
      ],
      "2026-11",
      { countProperty: true, countStudentLoan: false, countPension: true },
    );
    expect(selectNetWorthHistoryChange(series, "2026-11")?.change).toBe(-300);
  });

  it("is null with no earlier recorded month, or nothing at all", () => {
    expect(selectNetWorthHistoryChange([rec("2026-11", 400)], "2026-11")).toBeNull();
    expect(selectNetWorthHistoryChange([], "2026-11")).toBeNull();
  });
});
