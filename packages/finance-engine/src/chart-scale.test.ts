// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { nearDataAxis, selectChartScale } from "./chart-scale.js";

describe("selectChartScale", () => {
  it("places values and round ticks on one scale near the data", () => {
    // Span 3,300: a quarter is 825, so ticks every 1,000 and a pad of 250. The domain runs from
    // 186,000 to 189,500 (3,500 wide). 189,300 is 3,300 / 3,500 = 0.9429 up; the ticks are 0, 1,000,
    // 2,000 and 3,000 of 3,500.
    expect(selectChartScale([189_300, 186_000])).toEqual({
      fractions: [0.9429, 0],
      ticks: [
        { fraction: 0, label: "£186k" },
        { fraction: 0.2857, label: "£187k" },
        { fraction: 0.5714, label: "£188k" },
        { fraction: 0.8571, label: "£189k" },
      ],
    });
  });

  it("starts at £0 when asked", () => {
    // Top 80,000: a quarter is 20,000, so 0 to 80,000 in four steps. 40,000 is half way.
    expect(selectChartScale([40_000, 80_000], { fromZero: true })).toEqual({
      fractions: [0.5, 1],
      ticks: [0, 0.25, 0.5, 0.75, 1].map((fraction, i) => ({
        fraction,
        label: ["£0", "£20k", "£40k", "£60k", "£80k"][i],
      })),
    });
  });

  it("keeps an unchanging line inside its scale", () => {
    // 5,000 widens by 2,000 each way: 3,000 to 7,000 with ticks at 4,000 and 6,000 (a quarter and
    // three quarters up), and the line half way.
    expect(selectChartScale([5000, 5000])).toEqual({
      fractions: [0.5, 0.5],
      ticks: [
        { fraction: 0.25, label: "£4k" },
        { fraction: 0.75, label: "£6k" },
      ],
    });
  });

  it("rests a line at £0 throughout on its one tick", () => {
    expect(selectChartScale([0, 0])).toEqual({
      fractions: [0, 0],
      ticks: [{ fraction: 0, label: "£0" }],
    });
  });

  it("puts a value that is not a finite number in the middle, off the scale", () => {
    // From 1,000 and 2,000 alone: the domain is 1,000 to 2,000.
    const { fractions } = selectChartScale([1000, Number.NaN, 2000, Number.POSITIVE_INFINITY]);
    expect(fractions).toEqual([0, 0.5, 1, 0.5]);
  });

  it("runs through £0 when the values do", () => {
    // Span 4,000: steps of 1,000 give five ticks, too many, so a third, 1,333, rounds up to 2,000.
    expect(selectChartScale([-2000, 0, 2000])).toEqual({
      fractions: [0, 0.5, 1],
      ticks: [
        { fraction: 0, label: "-£2k" },
        { fraction: 0.5, label: "£0" },
        { fraction: 1, label: "£2k" },
      ],
    });
  });

  it("draws a change of pence as flat, with no amount on the scale twice", () => {
    // Widened by niceStep(1,000.35 / 4) = 500 each way: 500 to 1,500.35, so 35p is under a thousandth
    // of the plot.
    const { fractions, ticks } = selectChartScale([1000, 1000.35]);
    expect((fractions[1] ?? 0) - (fractions[0] ?? 0)).toBeLessThan(0.001);
    expect(new Set(ticks.map((t) => t.label)).size).toBe(ticks.length);
    expect(ticks.length).toBeGreaterThan(1);
  });

  it("draws a change of pence near £0 as flat, each tick at its own amount", () => {
    // Widened by 5: 0 to 5.50. A quarter is 1.375, so steps of 2 and a pad of 0.5: 0 to 5.50.
    // 50p is 0.5 / 5.5 = 0.0909 up; £2 and £4 are 0.3636 and 0.7273.
    expect(selectChartScale([0, 0.5])).toEqual({
      fractions: [0, 0.0909],
      ticks: [
        { fraction: 0, label: "£0" },
        { fraction: 0.3636, label: "£2" },
        { fraction: 0.7273, label: "£4" },
      ],
    });
    // Widened to -5.40 and 5.40. A quarter is 2.7, so steps of 5 and a pad of 1.25: -6.25 to 6.25.
    // -40p is 5.85 / 12.5 = 0.468 up, 40p is 6.65 / 12.5 = 0.532.
    expect(selectChartScale([-0.4, 0.4])).toEqual({
      fractions: [0.468, 0.532],
      ticks: [
        { fraction: 0.1, label: "-£5" },
        { fraction: 0.5, label: "£0" },
        { fraction: 0.9, label: "£5" },
      ],
    });
  });

  it("never steps by £2.50, whose ticks would round unevenly", () => {
    // Span 9: a quarter is 2.25, which goes up to 5. A pad of 1.25 gives 338.75 to 348.75.
    expect(selectChartScale([339, 348]).ticks.map((t) => t.label)).toEqual(["£340", "£345"]);
    // The same step from £0.
    expect(selectChartScale([9], { fromZero: true }).ticks.map((t) => t.label)).toEqual([
      "£0",
      "£5",
      "£10",
    ]);
  });

  it("puts a single value near the middle of its scale", () => {
    // 42 / 4 = 10.5 rounds up to 20: 22 to 62. Steps of 10 give five ticks, so a third, 13.3, rounds
    // up to 20 with a pad of 5: 20 to 65. 42 is 22 / 45 = 0.4889 up.
    expect(selectChartScale([42]).fractions).toEqual([0.4889]);
  });

  it("has no ticks with no values, or none that are finite", () => {
    expect(selectChartScale([Number.NaN])).toEqual({ fractions: [0.5], ticks: [] });
    expect(selectChartScale([])).toEqual({ fractions: [], ticks: [] });
  });
});

describe("nearDataAxis on a change of a few pounds", () => {
  it("never steps by less than £1, so no whole pound is a tick twice", () => {
    // Span 1: every division gives a step under 1, held at 1. Pad 0.25: 10 to 11, two ticks.
    expect(nearDataAxis([10, 11])).toEqual({ domain: [10, 11], ticks: [10, 11] });
  });
});
