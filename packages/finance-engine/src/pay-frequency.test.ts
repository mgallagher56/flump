import { describe, expect, it } from "vite-plus/test";
import {
  amountPerPayDay,
  annualFromPayDay,
  annualPayFromHourlyRate,
  PAY_DAYS_A_YEAR,
  payFrequencyOrMonthly,
  salaryFromHourlyAnswers,
  selectPayDayFigures,
} from "./pay-frequency.js";
import { figureKnown, figureUnknown } from "./picture/figure.js";

describe("PAY_DAYS_A_YEAR", () => {
  it("counts 12 months, 13 four-week periods, 26 fortnights and 52 weeks", () => {
    expect(PAY_DAYS_A_YEAR).toEqual({
      monthly: 12,
      "four-weekly": 13,
      fortnightly: 26,
      weekly: 52,
    });
  });
});

describe("annualPayFromHourlyRate", () => {
  it("multiplies the rate by the usual hours and 52 weeks", () => {
    // £12.21 x 37.5 hours = £457.875 a week; x 52 = £23,809.50.
    expect(annualPayFromHourlyRate(12.21, 37.5)).toBe(23_809.5);
  });

  it("rounds to the penny", () => {
    // £11.44 x 16.25 hours = £185.90 a week; x 52 = £9,666.80.
    expect(annualPayFromHourlyRate(11.44, 16.25)).toBe(9666.8);
    // £10.333 x 1 hour x 52 = £537.316, to the penny £537.32.
    expect(annualPayFromHourlyRate(10.333, 1)).toBe(537.32);
  });

  it("gives 0 for no hours, a negative or an unreadable figure", () => {
    expect(annualPayFromHourlyRate(15, 0)).toBe(0);
    expect(annualPayFromHourlyRate(-15, 10)).toBe(0);
    expect(annualPayFromHourlyRate(15, -10)).toBe(0);
    expect(annualPayFromHourlyRate(Number.NaN, 10)).toBe(0);
    expect(annualPayFromHourlyRate(15, Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("amountPerPayDay", () => {
  it("splits a year by the pay days for each frequency", () => {
    // £26,000 / 12 = £2,166.666..., to the penny £2,166.67.
    expect(amountPerPayDay(26_000, "monthly")).toBe(2166.67);
    // £26,000 / 13 = £2,000.
    expect(amountPerPayDay(26_000, "four-weekly")).toBe(2000);
    // £26,000 / 26 = £1,000.
    expect(amountPerPayDay(26_000, "fortnightly")).toBe(1000);
    // £26,000 / 52 = £500.
    expect(amountPerPayDay(26_000, "weekly")).toBe(500);
  });

  it("gives 0 for an unreadable year", () => {
    expect(amountPerPayDay(Number.NaN, "weekly")).toBe(0);
  });
});

describe("annualFromPayDay", () => {
  it("multiplies one pay day by the pay days in a year", () => {
    // £520 a week x 52 = £27,040.
    expect(annualFromPayDay(520, "weekly")).toBe(27_040);
    // £1,234.56 a fortnight x 26 = £32,098.56.
    expect(annualFromPayDay(1234.56, "fortnightly")).toBe(32_098.56);
    // £1,900 every 4 weeks x 13 = £24,700.
    expect(annualFromPayDay(1900, "four-weekly")).toBe(24_700);
    // £2,000 a month x 12 = £24,000.
    expect(annualFromPayDay(2000, "monthly")).toBe(24_000);
  });

  it("gives 0 for an unreadable amount", () => {
    expect(annualFromPayDay(Number.NaN, "monthly")).toBe(0);
  });
});

describe("payFrequencyOrMonthly", () => {
  it("keeps a known frequency and reads anything else as monthly", () => {
    expect(payFrequencyOrMonthly("weekly")).toBe("weekly");
    expect(payFrequencyOrMonthly("four-weekly")).toBe("four-weekly");
    expect(payFrequencyOrMonthly("daily")).toBe("monthly");
    expect(payFrequencyOrMonthly(null)).toBe("monthly");
  });
});

describe("salaryFromHourlyAnswers", () => {
  it("works out the salary when hourly with a rate and usual hours", () => {
    // £15 x 20 hours x 52 = £15,600.
    expect(
      salaryFromHourlyAnswers({ payBasis: "hourly", hourlyRate: 15, usualHoursAWeek: 20 }),
    ).toBe(15_600);
  });

  it("sets nothing for a salary basis, or with the rate or hours missing", () => {
    expect(
      salaryFromHourlyAnswers({ payBasis: "salary", hourlyRate: 15, usualHoursAWeek: 20 }),
    ).toBeNull();
    expect(
      salaryFromHourlyAnswers({ payBasis: "hourly", hourlyRate: null, usualHoursAWeek: 20 }),
    ).toBeNull();
    expect(
      salaryFromHourlyAnswers({ payBasis: "hourly", hourlyRate: 15, usualHoursAWeek: null }),
    ).toBeNull();
  });
});

/** A take-home figure with only the parts selectPayDayFigures reads filled in. */
const takeHomeOf = (basis: "worked-out" | "typed", annual: number) =>
  figureKnown({ basis, annual });

describe("selectPayDayFigures", () => {
  it("splits a worked-out year over the pay days, in whole pounds", () => {
    // Take-home £22,100 / 52 = £425 a week; salary £27,040 / 52 = £520 a week.
    expect(selectPayDayFigures(takeHomeOf("worked-out", 22_100), "weekly", 27_040)).toEqual({
      frequency: "weekly",
      payDays: 52,
      takeHome: 425,
      payBeforeTax: 520,
    });
    // Take-home £22,100 / 26 = £850 a fortnight; £30,000 / 26 = £1,153.85, shown as £1,154.
    expect(selectPayDayFigures(takeHomeOf("worked-out", 22_100), "fortnightly", 30_000)).toEqual({
      frequency: "fortnightly",
      payDays: 26,
      takeHome: 850,
      payBeforeTax: 1154,
    });
    // Take-home £20,000 / 13 = £1,538.46, shown as £1,538.
    expect(
      selectPayDayFigures(takeHomeOf("worked-out", 20_000), "four-weekly", 26_000)?.takeHome,
    ).toBe(1538);
  });

  it("has no pay before tax for a typed take-home", () => {
    // Typed £2,000 a month = £24,000 a year; / 52 = £461.54, shown as £462.
    expect(selectPayDayFigures(takeHomeOf("typed", 24_000), "weekly", null)).toEqual({
      frequency: "weekly",
      payDays: 52,
      takeHome: 462,
      payBeforeTax: null,
    });
  });

  it("is null when paid monthly or with no take-home figure", () => {
    expect(selectPayDayFigures(takeHomeOf("worked-out", 22_100), "monthly", 27_040)).toBeNull();
    expect(selectPayDayFigures(figureUnknown(["annualSalary"]), "weekly", null)).toBeNull();
  });
});
