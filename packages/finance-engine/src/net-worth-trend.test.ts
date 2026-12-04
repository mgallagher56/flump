import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_NET_WORTH_BASIS } from "./net-worth-basis.js";
import {
  formatTrendTodayLine,
  NET_WORTH_TREND_MAX_BARS,
  selectNetWorthTrend,
  TREND_FLOOR,
  TREND_LEVEL_HEIGHT,
  TREND_LEVEL_POUNDS,
  TREND_LEVEL_SHARE,
  TREND_MAX_GAP_DOTS,
} from "./net-worth-trend.js";
import { selectNetWorthSeries } from "./snapshots.js";

const rec = (month: string, netWorth: number) => ({ month, netWorth, allCarried: false });
const carried = (month: string, netWorth: number) => ({ month, netWorth, allCarried: true });

/** month, top, height of each bar: the geometry alone. */
const geometry = (trend: ReturnType<typeof selectNetWorthTrend>) =>
  trend?.bars.map((b) => [b.month, b.top, b.height]);

describe("selectNetWorthTrend", () => {
  it("draws positive months up from a zero line at the bottom", () => {
    // Range 0 to 4,000 (span 4,000). 1,000 is a quarter: top 75, height 25. 2,000 is half: top 50,
    // height 50. 4,000 fills it: top 0, height 100. Zero sits at the bottom (4,000 / 4,000 = 100).
    const trend = selectNetWorthTrend([
      rec("2026-09", 1000),
      rec("2026-10", 2000),
      rec("2026-11", 4000),
    ]);
    expect(trend?.zeroLine).toBe(100);
    expect(geometry(trend)).toEqual([
      ["2026-09", 75, 25],
      ["2026-10", 50, 50],
      ["2026-11", 0, 100],
    ]);
  });

  it("starts at zero, not at the smallest month, so a small change looks small", () => {
    // 10,000 then 10,500 then 11,000: range 0 to 11,000. Heights 10,000/11,000 = 90.91%,
    // 10,500/11,000 = 95.45%, 100%. A cropped scale would have drawn the first bar at 0.
    const trend = selectNetWorthTrend([
      rec("2026-09", 10_000),
      rec("2026-10", 10_500),
      rec("2026-11", 11_000),
    ]);
    expect(geometry(trend)).toEqual([
      ["2026-09", 9.09, 90.91],
      ["2026-10", 4.55, 95.45],
      ["2026-11", 0, 100],
    ]);
  });

  it("hangs negative months down from a zero line at the top", () => {
    // Range -4,000 to 0 (span 4,000). Zero at the top (0 / 4,000). -4,000 fills it (height 100),
    // -2,000 is half (50), -1,000 a quarter (25); each starts at the zero line, top 0.
    const trend = selectNetWorthTrend([
      rec("2026-09", -4000),
      rec("2026-10", -2000),
      rec("2026-11", -1000),
    ]);
    expect(trend?.zeroLine).toBe(0);
    expect(geometry(trend)).toEqual([
      ["2026-09", 0, 100],
      ["2026-10", 0, 50],
      ["2026-11", 0, 25],
    ]);
  });

  it("puts the zero line part way up when months are negative and positive", () => {
    // Range -1,000 to 3,000 (span 4,000). Zero is 3,000 / 4,000 = 75% down.
    // -1,000: starts at the zero line (top 75), height 25. 1,000: top (3,000-1,000)/4,000 = 50,
    // height 25. 3,000: top 0, height 75.
    const trend = selectNetWorthTrend([
      rec("2026-09", -1000),
      rec("2026-10", 1000),
      rec("2026-11", 3000),
    ]);
    expect(trend?.zeroLine).toBe(75);
    expect(geometry(trend)).toEqual([
      ["2026-09", 75, 25],
      ["2026-10", 50, 25],
      ["2026-11", 0, 75],
    ]);
  });

  it("draws a month at exactly zero as no bar on the zero line", () => {
    // Range 0 to 2,000. 0 has height 0 and its top on the zero line (100).
    const trend = selectNetWorthTrend([
      rec("2026-09", 0),
      rec("2026-10", 1000),
      rec("2026-11", 2000),
    ]);
    expect(geometry(trend)?.[0]).toEqual(["2026-09", 100, 0]);
  });

  it("keeps the last seven recorded months and marks only the last as latest", () => {
    const series = Array.from({ length: 9 }, (_, i) => rec(`2026-0${i + 1}`, (i + 1) * 100));
    const trend = selectNetWorthTrend(series);
    expect(trend?.bars.map((b) => b.month)).toEqual([
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
    ]);
    expect(trend?.bars.map((b) => b.latest)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(NET_WORTH_TREND_MAX_BARS).toBe(7);
  });

  it("skips carried months and counts them as missed before the next bar", () => {
    // Recorded May, June, September; July and August are carried: two months missed before
    // September, none before June (consecutive) or May (the first bar).
    const trend = selectNetWorthTrend([
      rec("2026-05", 1000),
      rec("2026-06", 1100),
      carried("2026-07", 1100),
      carried("2026-08", 1100),
      rec("2026-09", 1300),
      carried("2026-10", 1300),
    ]);
    expect(trend?.bars.map((b) => [b.month, b.missedBefore])).toEqual([
      ["2026-05", null],
      ["2026-06", null],
      ["2026-09", { from: "2026-07", to: "2026-08", count: 2 }],
    ]);
    expect(trend?.bars.at(-1)?.latest).toBe(true);
  });

  it("counts missed months across a year end", () => {
    // November 2025 to February 2026: December and January missed.
    const trend = selectNetWorthTrend([
      rec("2025-10", 100),
      rec("2025-11", 200),
      rec("2026-02", 300),
    ]);
    expect(trend?.bars.at(-1)?.missedBefore).toEqual({ from: "2025-12", to: "2026-01", count: 2 });
  });

  it("is null with no recorded months and draws fewer than three, carried months not counted", () => {
    expect(selectNetWorthTrend([])).toBeNull();
    // Only carried months: nothing recorded, so nothing to draw.
    expect(selectNetWorthTrend([carried("2026-10", 100), carried("2026-11", 100)])).toBeNull();
    // October 100 and December 200 recorded, November carried: two bars, not three.
    // Spread 200 - 100 = 100, not under max(100, 200 * 0.005 = 1), so not level: fitted.
    // 100 -> (0.3 + 0 * 0.7) * 100 = 30; 200 -> (0.3 + 1 * 0.7) * 100 = 100.
    // Uncropped range 0 to 200: heights 50 and 100. November is missed before December.
    const two = selectNetWorthTrend([
      rec("2026-10", 100),
      carried("2026-11", 100),
      rec("2026-12", 200),
    ]);
    expect(two?.recordedCount).toBe(2);
    expect(two?.scale).toBe("fitted");
    expect(two?.bars.map((b) => [b.month, b.height, b.fittedHeight, b.missedBefore])).toEqual([
      ["2026-10", 50, 30, null],
      ["2026-12", 100, 100, { from: "2026-11", to: "2026-11", count: 1 }],
    ]);
  });

  it("draws a flat series: level at 60% when positive, no bars on the zero line when all zero", () => {
    // 500 three times: all > 0, spread 0 < max(100, 500 * 0.005 = 2.5) -> level, every bar 60.
    // Uncropped range 0 to 500: each bar top 0, height 100.
    const flat = selectNetWorthTrend([
      rec("2026-09", 500),
      rec("2026-10", 500),
      rec("2026-11", 500),
    ]);
    expect(flat?.scale).toBe("fitted");
    expect(flat?.level).toBe(true);
    expect(flat?.bars.map((b) => [b.top, b.height, b.fittedHeight])).toEqual([
      [0, 100, 60],
      [0, 100, 60],
      [0, 100, 60],
    ]);

    // 0 three times: not all > 0 -> zero-line, never level. Span max(0) - min(0) = 0, so the zero
    // line and every top sit at the bottom (100) and every height is 0.
    const zero = selectNetWorthTrend([rec("2026-09", 0), rec("2026-10", 0), rec("2026-11", 0)]);
    expect(zero?.scale).toBe("zero-line");
    expect(zero?.level).toBe(false);
    expect(zero?.zeroLine).toBe(100);
    expect(zero?.bars.map((b) => [b.top, b.height, b.fittedHeight])).toEqual([
      [100, 0, 0],
      [100, 0, 0],
      [100, 0, 0],
    ]);
  });

  it("sorts its input, keeps the last of a duplicate month and skips invalid points", () => {
    // October appears twice: 900 wins. "2026-13", the two padded months and the NaN point are
    // skipped.
    // Range 0 to 900: September 300 is a third (height 33.33), October 900 is full, November 600
    // is two thirds (66.67).
    const trend = selectNetWorthTrend([
      rec("2026-11", 600),
      rec("2026-10", 100),
      rec("2026-13", 5000),
      rec("2026-12", Number.NaN),
      rec("2026-09", 300),
      rec("2026-10", 900),
      // After October, so a loose month pattern would read these as October and replace 900.
      rec("x2026-10", 7000),
      rec("2026-10x", 7000),
    ]);
    expect(geometry(trend)).toEqual([
      ["2026-09", 66.67, 33.33],
      ["2026-10", 0, 100],
      ["2026-11", 33.33, 66.67],
    ]);
    expect(trend?.bars.map((b) => b.netWorth)).toEqual([300, 900, 600]);
  });

  it("honours a smaller maxBars, still drawing when it keeps fewer than three bars", () => {
    const four = [rec("2026-07", 1), rec("2026-08", 2), rec("2026-09", 3), rec("2026-10", 4)];
    const trend = selectNetWorthTrend(four, { maxBars: 3 });
    expect(trend?.bars.map((b) => b.month)).toEqual(["2026-08", "2026-09", "2026-10"]);
    // maxBars 2 keeps September 3 and October 4: spread 1 < 100 -> level, both bars at 60.
    const two = selectNetWorthTrend(four, { maxBars: 2 });
    expect(two?.bars.map((b) => [b.month, b.fittedHeight])).toEqual([
      ["2026-09", 60],
      ["2026-10", 60],
    ]);
  });

  it("reads the joint-share net worth from selectNetWorthSeries", () => {
    // A joint current account at the default 50% share: 2,000, 3,000 and 4,000 recorded count as
    // 1,000, 1,500 and 2,000. Range 0 to 2,000: heights 50, 75 and 100.
    const series = selectNetWorthSeries(
      [{ id: "a", type: "Current Account", ownership: "joint" }],
      [
        { accountId: "a", year: 2026, month: 9, value: 2000 },
        { accountId: "a", year: 2026, month: 10, value: 3000 },
        { accountId: "a", year: 2026, month: 11, value: 4000 },
      ],
      DEFAULT_NET_WORTH_BASIS,
    );
    const trend = selectNetWorthTrend(series);
    expect(trend?.bars.map((b) => [b.netWorth, b.height])).toEqual([
      [1000, 50],
      [1500, 75],
      [2000, 100],
    ]);
  });
});

describe("selectNetWorthTrend fitted, zero-line and today's bar (W2 A3, G7, Q3, Q4, Q6)", () => {
  it("exports the A3 and Q6 constants", () => {
    expect(TREND_FLOOR).toBe(0.3);
    expect(TREND_LEVEL_SHARE).toBe(0.005);
    expect(TREND_LEVEL_POUNDS).toBe(100);
    expect(TREND_LEVEL_HEIGHT).toBe(0.6);
    expect(TREND_MAX_GAP_DOTS).toBe(3);
  });

  it("fits a rising run from a 30% floor to 100% while keeping uncropped heights", () => {
    // Values: 10,000, 12,000, 15,000. All > 0.
    // Spread: 15,000 - 10,000 = 5,000 >= max(100, 15,000 * 0.005 = 75) -> not level.
    // Fitted heights:
    //   10,000: (0.3 + ((10,000 - 10,000) / 5,000) * 0.7) * 100 = 30
    //   12,000: (0.3 + ((12,000 - 10,000) / 5,000) * 0.7) * 100 = (0.3 + 0.4 * 0.7) * 100 = 58
    //   15,000: (0.3 + ((15,000 - 10,000) / 5,000) * 0.7) * 100 = 100
    // Uncropped heights (range 0..15,000): 66.67, 80, 100.
    const trend = selectNetWorthTrend([
      rec("2026-09", 10_000),
      rec("2026-10", 12_000),
      rec("2026-11", 15_000),
    ]);
    expect(trend?.scale).toBe("fitted");
    expect(trend?.level).toBe(false);
    expect(trend?.recordedCount).toBe(3);
    expect(trend?.today).toBeNull();
    expect(trend?.bars.map((b) => [b.fittedHeight, b.height, b.isToday])).toEqual([
      [30, 66.67, false],
      [58, 80, false],
      [100, 100, false],
    ]);
  });

  it("draws a fall simply as a shorter bar on the fitted range", () => {
    // Values: 50,000, 52,000, 48,000. lo = 48,000, hi = 52,000, range = 4,000.
    // Spread 4,000 >= max(100, 52,000 * 0.005 = 260) -> not level.
    // 48,000 -> 30; 50,000 -> 0.3 + 0.5 * 0.7 = 0.65 -> 65; 52,000 -> 100.
    const trend = selectNetWorthTrend([
      rec("2026-09", 50_000),
      rec("2026-10", 52_000),
      rec("2026-11", 48_000),
    ]);
    expect(trend?.scale).toBe("fitted");
    expect(trend?.level).toBe(false);
    expect(trend?.bars.map((b) => b.fittedHeight)).toEqual([65, 100, 30]);
  });

  it("draws level at 60% when spread is under 0.5% of the largest month (edge test)", () => {
    // Largest = 100,000 -> 0.5% threshold = 500 (beats £100).
    // Edge below (spread 499: 99,501 and 100,000): level = true, all 60.
    const levelTrend = selectNetWorthTrend([
      rec("2026-09", 99_501),
      rec("2026-10", 99_800),
      rec("2026-11", 100_000),
    ]);
    expect(levelTrend?.scale).toBe("fitted");
    expect(levelTrend?.level).toBe(true);
    expect(levelTrend?.bars.map((b) => b.fittedHeight)).toEqual([60, 60, 60]);

    // Edge exact (spread 500: 99,500 and 100,000): 500 < 500 is false -> fitted (30..100).
    // 99,750 -> 0.3 + (250 / 500) * 0.7 = 65.
    const fittedTrend = selectNetWorthTrend([
      rec("2026-09", 99_500),
      rec("2026-10", 99_750),
      rec("2026-11", 100_000),
    ]);
    expect(fittedTrend?.level).toBe(false);
    expect(fittedTrend?.bars.map((b) => b.fittedHeight)).toEqual([30, 65, 100]);
  });

  it("draws level at 60% when spread is under £100 even if >= 0.5% (edge test)", () => {
    // Largest = 5,000 -> 0.5% = 25, so £100 threshold governs.
    // Spread 99 (4,901 to 5,000): 99 < 100 -> level = true, all 60.
    const levelTrend = selectNetWorthTrend([
      rec("2026-09", 4901),
      rec("2026-10", 4950),
      rec("2026-11", 5000),
    ]);
    expect(levelTrend?.level).toBe(true);
    expect(levelTrend?.bars.map((b) => b.fittedHeight)).toEqual([60, 60, 60]);

    // Spread 100 (4,900 to 5,000): 100 < 100 is false -> fitted (30, 65, 100).
    const fittedTrend = selectNetWorthTrend([
      rec("2026-09", 4900),
      rec("2026-10", 4950),
      rec("2026-11", 5000),
    ]);
    expect(fittedTrend?.level).toBe(false);
    expect(fittedTrend?.bars.map((b) => b.fittedHeight)).toEqual([30, 65, 100]);
  });

  it("draws one positive month as one bar at 60% on the fitted scale", () => {
    const trend = selectNetWorthTrend([rec("2026-11", 42_000)]);
    expect(trend).not.toBeNull();
    expect(trend?.scale).toBe("fitted");
    expect(trend?.level).toBe(true);
    expect(trend?.recordedCount).toBe(1);
    expect(trend?.bars).toHaveLength(1);
    expect(trend?.bars[0]).toMatchObject({
      month: "2026-11",
      netWorth: 42_000,
      latest: true,
      isToday: false,
      fittedHeight: 60,
    });
  });

  it("draws every month above zero by a pound on the fitted scale", () => {
    // [1, 2, 5]: all > 0, spread 4 < 100 -> level at 60.
    const tiny = selectNetWorthTrend([rec("2026-09", 1), rec("2026-10", 2), rec("2026-11", 5)]);
    expect(tiny?.scale).toBe("fitted");
    expect(tiny?.level).toBe(true);
    expect(tiny?.bars.map((b) => b.fittedHeight)).toEqual([60, 60, 60]);

    // [1, 50, 200]: all > 0, spread 199 >= 100 -> fitted.
    // 1 -> 30; 50 -> (0.3 + (49 / 199) * 0.7) * 100 = 47.236... -> 47.24; 200 -> 100.
    const small = selectNetWorthTrend([rec("2026-09", 1), rec("2026-10", 50), rec("2026-11", 200)]);
    expect(small?.scale).toBe("fitted");
    expect(small?.level).toBe(false);
    expect(small?.bars.map((b) => b.fittedHeight)).toEqual([30, 47.24, 100]);
  });

  it("appends today's bar when this month has no check-in, and omits it when checked in", () => {
    // 3 check-ins ending Nov (10,000, 11,000, 12,000) + today Dec = 12,000:
    // Spread 2,000 -> fitted: Nov 100, Dec 100 (last two bars equal when netWorth unchanged).
    const withToday = selectNetWorthTrend(
      [rec("2026-09", 10_000), rec("2026-10", 11_000), rec("2026-11", 12_000)],
      { now: { month: "2026-12", netWorth: 12_000 } },
    );
    expect(withToday?.recordedCount).toBe(3);
    expect(withToday?.today).toEqual({ month: "2026-12", netWorth: 12_000 });
    expect(withToday?.bars).toHaveLength(4);
    expect(withToday?.bars.map((b) => [b.month, b.latest, b.isToday, b.fittedHeight])).toEqual([
      ["2026-09", false, false, 30],
      ["2026-10", false, false, 65],
      ["2026-11", false, false, 100],
      ["2026-12", true, true, 100],
    ]);

    // When December already has a check-in, today is NOT appended.
    const checkedIn = selectNetWorthTrend(
      [rec("2026-10", 11_000), rec("2026-11", 12_000), rec("2026-12", 12_500)],
      { now: { month: "2026-12", netWorth: 12_500 } },
    );
    expect(checkedIn?.today).toBeNull();
    expect(checkedIn?.recordedCount).toBe(3);
    expect(checkedIn?.bars.map((b) => [b.month, b.latest, b.isToday])).toEqual([
      ["2026-10", false, false],
      ["2026-11", false, false],
      ["2026-12", true, false],
    ]);
  });

  it("caps at seven bars when more than seven recorded months exist, with or without today", () => {
    const nine = Array.from({ length: 9 }, (_, i) => rec(`2026-0${i + 1}`, (i + 1) * 1000));
    const withoutToday = selectNetWorthTrend(nine);
    expect(withoutToday?.bars.map((b) => b.month)).toEqual([
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
    ]);
    expect(withoutToday?.recordedCount).toBe(7);

    // With today in October, keeps 6 check-ins (Apr..Sep) + today (Oct) = 7 bars total.
    const withToday = selectNetWorthTrend(nine, {
      now: { month: "2026-10", netWorth: 10_000 },
    });
    expect(withToday?.bars.map((b) => [b.month, b.isToday])).toEqual([
      ["2026-04", false],
      ["2026-05", false],
      ["2026-06", false],
      ["2026-07", false],
      ["2026-08", false],
      ["2026-09", false],
      ["2026-10", true],
    ]);
    expect(withToday?.recordedCount).toBe(6);
    expect(withToday?.today).toEqual({ month: "2026-10", netWorth: 10_000 });
  });

  it("uses zero-line uncropped geometry whenever any month is zero or below", () => {
    // 1. One month at exactly zero: [0, 1000, 2000] -> zeroLine 100, heights 0, 50, 100.
    const withZero = selectNetWorthTrend([
      rec("2026-09", 0),
      rec("2026-10", 1000),
      rec("2026-11", 2000),
    ]);
    expect(withZero?.scale).toBe("zero-line");
    expect(withZero?.level).toBe(false);
    expect(withZero?.zeroLine).toBe(100);
    expect(withZero?.bars.map((b) => [b.top, b.height, b.fittedHeight])).toEqual([
      [100, 0, 0],
      [50, 50, 50],
      [0, 100, 100],
    ]);

    // 2. One month below zero: [-1000, 1000, 3000] -> span 4000, zeroLine 75.
    const oneBelow = selectNetWorthTrend([
      rec("2026-09", -1000),
      rec("2026-10", 1000),
      rec("2026-11", 3000),
    ]);
    expect(oneBelow?.scale).toBe("zero-line");
    expect(oneBelow?.zeroLine).toBe(75);
    expect(oneBelow?.bars.map((b) => [b.top, b.height, b.fittedHeight])).toEqual([
      [75, 25, 25],
      [50, 25, 25],
      [0, 75, 75],
    ]);

    // 3. Every month below zero: [-4000, -2000, -1000] -> span 4000, zeroLine 0.
    const allBelow = selectNetWorthTrend([
      rec("2026-09", -4000),
      rec("2026-10", -2000),
      rec("2026-11", -1000),
    ]);
    expect(allBelow?.scale).toBe("zero-line");
    expect(allBelow?.zeroLine).toBe(0);
    expect(allBelow?.bars.map((b) => [b.top, b.height, b.fittedHeight])).toEqual([
      [0, 100, 100],
      [0, 50, 50],
      [0, 25, 25],
    ]);

    // 4. Crossing zero down and back up: [2000, 500, -1000, -500, 1000].
    // high = 2000, low = -1000, span = 3000. zeroLine = 2000/3000 = 66.67.
    // 2000: top 0, height 66.67; 500: top 1500/3000=50, height 16.67;
    // -1000: top 66.67, height 33.33; -500: top 66.67, height 16.67;
    // 1000: top 1000/3000=33.33, height 33.33.
    const crossing = selectNetWorthTrend([
      rec("2026-07", 2000),
      rec("2026-08", 500),
      rec("2026-09", -1000),
      rec("2026-10", -500),
      rec("2026-11", 1000),
    ]);
    expect(crossing?.scale).toBe("zero-line");
    expect(crossing?.zeroLine).toBe(66.67);
    expect(crossing?.bars.map((b) => [b.top, b.height, b.fittedHeight])).toEqual([
      [0, 66.67, 66.67],
      [50, 16.67, 16.67],
      [66.67, 33.33, 33.33],
      [66.67, 16.67, 16.67],
      [33.33, 33.33, 33.33],
    ]);

    // 5. Single month below zero: [-5000] -> zeroLine 0, top 0, height 100.
    const singleNegative = selectNetWorthTrend([rec("2026-11", -5000)]);
    expect(singleNegative?.scale).toBe("zero-line");
    expect(singleNegative?.zeroLine).toBe(0);
    expect(singleNegative?.bars.map((b) => [b.top, b.height, b.fittedHeight])).toEqual([
      [0, 100, 100],
    ]);

    // 6. Single month at zero: [0] -> zeroLine 100, top 100, height 0.
    const singleZero = selectNetWorthTrend([rec("2026-11", 0)]);
    expect(singleZero?.scale).toBe("zero-line");
    expect(singleZero?.zeroLine).toBe(100);
    expect(singleZero?.bars.map((b) => [b.top, b.height, b.fittedHeight])).toEqual([[100, 0, 0]]);
  });

  it("handles gaps and ignores invalid now values", () => {
    const gaps = selectNetWorthTrend([rec("2026-05", 10_000), rec("2026-11", 15_000)], {
      now: { month: "bad-month", netWorth: 16_000 },
    });
    expect(gaps?.today).toBeNull();
    expect(gaps?.bars.map((b) => b.missedBefore)).toEqual([
      null,
      { from: "2026-06", to: "2026-10", count: 5 },
    ]);
    const nanNow = selectNetWorthTrend([rec("2026-11", 15_000)], {
      now: { month: "2026-12", netWorth: Number.NaN },
    });
    expect(nanNow?.today).toBeNull();
    expect(nanNow?.bars).toHaveLength(1);
    expect(selectNetWorthTrend([rec("2026-11", 15_000)], { maxBars: 0 })).toBeNull();
    expect(
      selectNetWorthTrend([rec("2026-11", 15_000)], {
        maxBars: 1,
        now: { month: "2026-12", netWorth: 16_000 },
      }),
    ).toBeNull();
    expect(selectNetWorthTrend([rec("2026-11", 15_000)], { maxBars: 1 })?.bars).toHaveLength(1);
    expect(
      selectNetWorthTrend([rec("2026-10", 14_000), rec("2026-11", 15_000)], {
        maxBars: 2,
        now: { month: "2026-12", netWorth: 16_000 },
      })?.bars.map((b) => b.month),
    ).toEqual(["2026-11", "2026-12"]);
    expect(selectNetWorthTrend([], { now: { month: "2026-12", netWorth: 100 } })).toBeNull();
  });

  it("reports level only on the fitted scale, never on a zero-line trend whose months are close", () => {
    // 1,000, 1,010, 1,020: all > 0, so fitted. Spread 20 < max(100, 1,020 * 0.005 = 5.1) -> level,
    // every fittedHeight 60. The uncropped heights stay: range 0 to 1,020, 1,000 / 1,020 =
    // 98.039... -> 98.04, 1,010 / 1,020 = 99.019... -> 99.02, 100.
    const close = selectNetWorthTrend([
      rec("2026-09", 1000),
      rec("2026-10", 1010),
      rec("2026-11", 1020),
    ]);
    expect(close?.scale).toBe("fitted");
    expect(close?.level).toBe(true);
    expect(close?.bars.map((b) => [b.height, b.fittedHeight])).toEqual([
      [98.04, 60],
      [99.02, 60],
      [100, 60],
    ]);

    // Every month below zero: -50, -20, -10. Not all > 0, so zero-line.
    // Spread 40 < max(100, 50 * 0.005, 10 * 0.005) would count as level; level stays false.
    // Range -50 to 0 (span 50): heights 50/50 = 100, 20/50 = 40, 10/50 = 20.
    const negative = selectNetWorthTrend([
      rec("2026-09", -50),
      rec("2026-10", -20),
      rec("2026-11", -10),
    ]);
    expect(negative?.scale).toBe("zero-line");
    expect(negative?.level).toBe(false);
    expect(negative?.bars.map((b) => [b.height, b.fittedHeight])).toEqual([
      [100, 100],
      [40, 40],
      [20, 20],
    ]);
  });

  it("formats Today's bar line consistently for web and mobile (G8, Q3)", () => {
    expect(formatTrendTodayLine("£641,700")).toBe("Today: £641,700");
    expect(formatTrendTodayLine("minus £6,400")).toBe("Today: minus £6,400");
  });
});
