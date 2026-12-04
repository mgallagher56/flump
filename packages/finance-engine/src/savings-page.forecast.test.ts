// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { calculateRealRate, DEFAULT_RETIREMENT_INFLATION_RATE } from "./real-rate.js";
import {
  formatSavingsDuration as formatDuration,
  formatSavingsRate as formatRate,
  monthsToGoal,
  projectSavings,
  TODAYS_MONEY_INFLATION,
} from "./savings-page.js";

describe("projectSavings", () => {
  it("compounds monthly and splits paid in from interest", () => {
    const result = projectSavings({
      starting: 21_000,
      monthly: 300,
      rate: 4,
      years: 5,
      todaysMoney: false,
    });
    expect(result.points).toHaveLength(6);
    expect(result.paidIn).toBe(18_000);
    expect(result.final).toBeGreaterThan(21_000 + 18_000);
    expect(result.interest).toBeCloseTo(result.final - 39_000, 6);
    expect(result.flat).toBe(false);
  });

  it("grows at the AER, the same basis as the interest headline", () => {
    // £10,000 at 5% AER, nothing added, 1 year: 10,000 × 1.05 = £10,500, interest £500.
    const result = projectSavings({
      starting: 10_000,
      monthly: 0,
      rate: 5,
      years: 1,
      todaysMoney: false,
    });
    expect(result.final).toBeCloseTo(10_500, 6);
    expect(result.interest).toBeCloseTo(500, 6);
  });

  it("is flat with nothing paid in and no rate", () => {
    const result = projectSavings({
      starting: 21_000,
      monthly: 0,
      rate: 0,
      years: 5,
      todaysMoney: false,
    });
    expect(result.flat).toBe(true);
    expect(result.final).toBe(21_000);
  });

  it("is flat with an empty starting amount, no monthly amount and a rate", () => {
    expect(
      projectSavings({ starting: 0, monthly: 0, rate: 4, years: 5, todaysMoney: false }).flat,
    ).toBe(true);
  });

  it("allows for inflation with the engine's real rate in today's money, never below 0", () => {
    // The same conversion as the retirement projection: (1 + rate) / (1 + inflation) - 1.
    expect(TODAYS_MONEY_INFLATION).toBe(DEFAULT_RETIREMENT_INFLATION_RATE * 100);
    expect(
      projectSavings({ starting: 1000, monthly: 0, rate: 4, years: 1, todaysMoney: true })
        .effectiveRate,
    ).toBeCloseTo(calculateRealRate(0.04, DEFAULT_RETIREMENT_INFLATION_RATE) * 100, 10);
    expect(
      projectSavings({ starting: 1000, monthly: 0, rate: 1, years: 1, todaysMoney: true })
        .effectiveRate,
    ).toBe(0);
  });
});

describe("monthsToGoal", () => {
  it("says when the starting amount already meets the goal", () => {
    expect(monthsToGoal({ starting: 5000, monthly: 0, effectiveRate: 0, goal: 4000 })).toEqual({
      status: "reached",
    });
  });
  it("counts the months to a goal", () => {
    expect(monthsToGoal({ starting: 0, monthly: 100, effectiveRate: 0, goal: 1000 })).toEqual({
      status: "months",
      months: 10,
    });
  });
  it("gives up after 50 years", () => {
    expect(monthsToGoal({ starting: 0, monthly: 0, effectiveRate: 0, goal: 1000 })).toEqual({
      status: "not-reached",
    });
  });
});

describe("formatting", () => {
  it("reads durations over 24 months as years and months", () => {
    expect(formatDuration(20)).toBe("20 months");
    expect(formatDuration(30)).toBe("2 years 6 months");
    expect(formatDuration(36)).toBe("3 years");
  });
  it("shows a computed rate to 1 decimal place", () => {
    expect(formatRate(4)).toBe("4%");
    expect(formatRate(6.375)).toBe("6.4%");
  });
});
