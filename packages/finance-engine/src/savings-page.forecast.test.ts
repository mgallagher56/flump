// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { calculateRealRate, DEFAULT_RETIREMENT_INFLATION_RATE } from "./real-rate.js";
import {
  formatSavingsDuration as formatDuration,
  formatSavingsRate as formatRate,
  monthsToGoal,
  projectSavings,
  selectSavingsForecast,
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

describe("selectSavingsForecast's range", () => {
  const values = { monthly: 0, rate: 5, years: 1, todaysMoney: false, goal: null };

  it("runs one point either side of the rate", () => {
    // £10,000 for a year, nothing added: 10,000 × 1.04 = £10,400 and 10,000 × 1.06 = £10,600.
    const { projection, range } = selectSavingsForecast(values, 10_000);
    expect(projection.final).toBeCloseTo(10_500, 6);
    expect(range).toMatchObject({ lowRate: 4, highRate: 6 });
    expect(range?.low.final).toBeCloseTo(10_400, 6);
    expect(range?.high.final).toBeCloseTo(10_600, 6);
  });

  it("keeps the rates it names to the places typed", () => {
    expect(selectSavingsForecast({ ...values, rate: 4.1 }, 10_000).range).toMatchObject({
      lowRate: 3.1,
      highRate: 5.1,
    });
  });

  it("never runs below 0%", () => {
    const { range } = selectSavingsForecast({ ...values, rate: 0.5 }, 10_000);
    expect(range?.lowRate).toBe(0);
    expect(range?.low.final).toBe(10_000);
    expect(selectSavingsForecast({ ...values, rate: 0, monthly: 100 }, 10_000).range).toMatchObject(
      { lowRate: 0, highRate: 1 },
    );
  });

  it("has none without a rate, on a flat balance, or when both ends round alike", () => {
    expect(selectSavingsForecast({ ...values, rate: null, monthly: 100 }, 10_000).range).toBeNull();
    expect(selectSavingsForecast({ ...values, rate: 0 }, 10_000).range).toBeNull();
    // £5 for a year: £5.20 at 4% and £5.30 at 6%, both £5.
    expect(selectSavingsForecast(values, 5).range).toBeNull();
  });

  it("holds an end below inflation at no real growth in today's money", () => {
    const { projection, range } = selectSavingsForecast(
      { ...values, todaysMoney: true, rate: TODAYS_MONEY_INFLATION + 0.5 },
      10_000,
    );
    expect(range?.low.final).toBe(10_000);
    expect(projection.final).toBeGreaterThan(10_000);
  });

  it("times the goal on the rate itself", () => {
    // 10,000 × 1.05^(n/12) first passes 10,500 at n = 12.
    expect(selectSavingsForecast({ ...values, goal: 10_499 }, 10_000).goal).toEqual({
      status: "months",
      months: 12,
    });
  });
});
