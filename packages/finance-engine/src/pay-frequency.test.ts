import { describe, expect, it } from "vite-plus/test";
import {
  amountPerPayDay,
  annualFromPayDay,
  annualPayFromHourlyRate,
  apiPayFrequency,
  API_PAY_FREQUENCIES,
  averageLoggedHoursAWeek,
  daysInPeriod,
  formatHoursStretch,
  hoursStretch,
  finishedMonthStarts,
  latestWeekStart,
  stretchHasEnded,
  PAY_DAYS_A_YEAR,
  PAY_FREQUENCIES,
  payFrequencyFromApi,
  payFrequencyOrMonthly,
  salaryFromHourlyAnswers,
  selectPayDayFigures,
} from "./pay-frequency.js";
import { figureKnown, figureUnknown } from "./picture/figure.js";

describe("PAY_DAYS_A_YEAR", () => {
  it("counts 12 months, 2 in each month, 13 four-week periods, 26 fortnights and 52 weeks", () => {
    expect(PAY_DAYS_A_YEAR).toEqual({
      monthly: 12,
      "twice-monthly": 24,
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
    // £26,000 / 24 = £1,083.333, to the penny £1,083.33.
    expect(amountPerPayDay(26_000, "twice-monthly")).toBe(1083.33);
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
    // £1,000 twice a month x 24 = £24,000, the same as £2,000 a month.
    expect(annualFromPayDay(1000, "twice-monthly")).toBe(24_000);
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

describe("a frequency as the API's two fields", () => {
  it("sends pay twice a month as monthly with paidTwiceAMonth, and the rest as they are", () => {
    expect(apiPayFrequency("twice-monthly")).toEqual({
      payFrequency: "monthly",
      paidTwiceAMonth: true,
    });
    expect(apiPayFrequency("monthly")).toEqual({ payFrequency: "monthly", paidTwiceAMonth: false });
    expect(apiPayFrequency("weekly")).toEqual({ payFrequency: "weekly", paidTwiceAMonth: false });
  });

  it("reads each frequency back, and only a value the API knows is ever sent", () => {
    for (const frequency of PAY_FREQUENCIES) {
      expect(payFrequencyFromApi(apiPayFrequency(frequency))).toBe(frequency);
      expect(API_PAY_FREQUENCIES).toContain(apiPayFrequency(frequency).payFrequency);
    }
  });

  it("reads a profile without the second field, or with none, as before", () => {
    expect(payFrequencyFromApi({ payFrequency: "monthly" })).toBe("monthly");
    expect(payFrequencyFromApi({ payFrequency: "fortnightly" })).toBe("fortnightly");
    expect(payFrequencyFromApi({ payFrequency: "weekly", paidTwiceAMonth: true })).toBe("weekly");
    expect(payFrequencyFromApi(null)).toBe("monthly");
  });
});

describe("salaryFromHourlyAnswers", () => {
  it("works out the salary when hourly with a rate and usual hours", () => {
    // £15 x 20 hours x 52 = £15,600.
    expect(
      salaryFromHourlyAnswers({ payBasis: "hourly", hourlyRate: 15, usualHoursAWeek: 20 }),
    ).toBe(15_600);
  });

  it("uses the logged average over the usual hours when there is one", () => {
    // £15 x 24 logged hours x 52 = £18,720 (usual 20 hours would give £15,600).
    expect(
      salaryFromHourlyAnswers({
        payBasis: "hourly",
        hourlyRate: 15,
        usualHoursAWeek: 20,
        loggedHoursAWeek: 24,
      }),
    ).toBe(18_720);
    // No log: back to the usual hours, £15 x 20 x 52 = £15,600.
    expect(
      salaryFromHourlyAnswers({
        payBasis: "hourly",
        hourlyRate: 15,
        usualHoursAWeek: 20,
        loggedHoursAWeek: null,
      }),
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

/** A take-home figure with only the part selectPayDayFigures reads filled in. */
const takeHomeOf = (annual: number) => figureKnown({ annual });

describe("selectPayDayFigures", () => {
  it("splits the yearly take-home over the pay days, in whole pounds", () => {
    // £22,100 / 52 = £425 a week.
    expect(selectPayDayFigures(takeHomeOf(22_100), "weekly")).toEqual({
      frequency: "weekly",
      payDays: 52,
      takeHome: 425,
    });
    // £22,100 / 26 = £850 a fortnight.
    expect(selectPayDayFigures(takeHomeOf(22_100), "fortnightly")?.takeHome).toBe(850);
    // £20,000 / 13 = £1,538.46, shown as £1,538.
    expect(selectPayDayFigures(takeHomeOf(20_000), "four-weekly")?.takeHome).toBe(1538);
    // £22,100 / 24 = £920.83, shown as £921.
    expect(selectPayDayFigures(takeHomeOf(22_100), "twice-monthly")).toEqual({
      frequency: "twice-monthly",
      payDays: 24,
      takeHome: 921,
    });
    // £24,000 / 52 = £461.54, shown as £462.
    expect(selectPayDayFigures(takeHomeOf(24_000), "weekly")?.takeHome).toBe(462);
  });

  it("is null when paid monthly or with no take-home figure", () => {
    expect(selectPayDayFigures(takeHomeOf(22_100), "monthly")).toBeNull();
    expect(selectPayDayFigures(figureUnknown(["annualSalary"]), "weekly")).toBeNull();
  });
});

describe("daysInPeriod", () => {
  it("counts both ends", () => {
    // Monday 5 Jan to Sunday 11 Jan 2026: 7 days.
    expect(daysInPeriod("2026-01-05", "2026-01-11")).toBe(7);
    // One day on its own: 1.
    expect(daysInPeriod("2026-01-05", "2026-01-05")).toBe(1);
    // February 2028 has 29 days.
    expect(daysInPeriod("2028-02-01", "2028-02-29")).toBe(29);
  });

  it("gives 0 for an end before the start or a date that does not read", () => {
    expect(daysInPeriod("2026-01-06", "2026-01-05")).toBe(0);
    expect(daysInPeriod("not a date", "2026-01-05")).toBe(0);
    expect(daysInPeriod("2026-01-05", "nope")).toBe(0);
  });
});

/** A logged week starting on the given Monday. */
const week = (start: string, end: string, hours: number) => ({
  periodStart: start,
  periodEnd: end,
  hours,
});

describe("averageLoggedHoursAWeek", () => {
  it("gives null with no logs", () => {
    expect(averageLoggedHoursAWeek([])).toBeNull();
  });

  it("averages weeks by their days", () => {
    // 30 + 40 hours over 14 days = 5 a day; x 7 = 35 hours a week.
    expect(
      averageLoggedHoursAWeek([
        week("2026-01-05", "2026-01-11", 30),
        week("2026-01-12", "2026-01-18", 40),
      ]),
    ).toBe(35);
  });

  it("weighs a month by its days", () => {
    // January 2026: 31 days, 124 hours = 4 a day; x 7 = 28. Plus a week of 42 hours (6 a day):
    // 166 hours over 38 days = 4.368421 a day; x 7 = 30.578947, to 2 places 30.58.
    expect(
      averageLoggedHoursAWeek([
        { periodStart: "2026-01-01", periodEnd: "2026-01-31", hours: 124 },
        week("2026-02-02", "2026-02-08", 42),
      ]),
    ).toBe(30.58);
  });

  it("stops once the newest logs cover 13 weeks, counting the log that crosses whole", () => {
    // 14 weeks: the oldest (2026-01-05) had 70 hours, the 13 newer ones 20 each. The 13 newest
    // weeks cover 91 days, so the oldest is left out: 260 / 91 x 7 = 20.
    const logs = [week("2026-01-05", "2026-01-11", 70)];
    for (let i = 1; i <= 13; i += 1) {
      const start = new Date(Date.UTC(2026, 0, 5 + 7 * i));
      const end = new Date(Date.UTC(2026, 0, 11 + 7 * i));
      logs.push(week(start.toISOString().slice(0, 10), end.toISOString().slice(0, 10), 20));
    }
    expect(averageLoggedHoursAWeek(logs)).toBe(20);
    // With only 12 newer weeks (84 days) the oldest still counts: (240 + 70) / 91 x 7 = 23.846,
    // to 2 places 23.85.
    expect(averageLoggedHoursAWeek(logs.slice(0, 13))).toBe(23.85);
  });

  it("reads newest first whatever order the logs come in", () => {
    // Same 14 weeks as above, reversed: still 20.
    const logs = [week("2026-01-05", "2026-01-11", 70)];
    for (let i = 1; i <= 13; i += 1) {
      const start = new Date(Date.UTC(2026, 0, 5 + 7 * i));
      const end = new Date(Date.UTC(2026, 0, 11 + 7 * i));
      logs.push(week(start.toISOString().slice(0, 10), end.toISOString().slice(0, 10), 20));
    }
    expect(averageLoggedHoursAWeek([...logs].reverse())).toBe(20);
  });

  it("skips a log whose dates do not read and counts negative hours as none", () => {
    // The broken log is skipped; the week of -5 hours counts as 0: 35 / 14 x 7 = 17.5.
    expect(
      averageLoggedHoursAWeek([
        week("2026-01-12", "2026-01-05", 99),
        week("2026-01-05", "2026-01-11", 35),
        week("2026-01-12", "2026-01-18", -5),
      ]),
    ).toBe(17.5);
  });
});

describe("hoursStretch", () => {
  it("runs a week 7 days from the day picked, across a month and a year end", () => {
    expect(hoursStretch("week", "2026-12-07")).toEqual({
      periodStart: "2026-12-07",
      periodEnd: "2026-12-13",
    });
    expect(hoursStretch("week", "2026-12-28")).toEqual({
      periodStart: "2026-12-28",
      periodEnd: "2027-01-03",
    });
  });

  it("takes the whole calendar month a day falls in", () => {
    expect(hoursStretch("month", "2026-12-18")).toEqual({
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
    });
    // 2028 is a leap year: 29 days in February.
    expect(hoursStretch("month", "2028-02-10")).toEqual({
      periodStart: "2028-02-01",
      periodEnd: "2028-02-29",
    });
    expect(hoursStretch("month", "2027-02-10").periodEnd).toBe("2027-02-28");
  });
});

describe("finishedMonthStarts", () => {
  it("lists the months that have ended, newest first, across a year end", () => {
    expect(finishedMonthStarts("2027-02-14", 4)).toEqual([
      "2027-01-01",
      "2026-12-01",
      "2026-11-01",
      "2026-10-01",
    ]);
    expect(finishedMonthStarts("2027-02-14", 0)).toEqual([]);
  });

  it("offers this month on its last day", () => {
    expect(finishedMonthStarts("2027-02-28", 2)).toEqual(["2027-02-01", "2027-01-01"]);
    expect(finishedMonthStarts("2026-12-31", 1)).toEqual(["2026-12-01"]);
  });
});

describe("latestWeekStart and stretchHasEnded", () => {
  it("a week ending today starts six days before, across a month end", () => {
    expect(latestWeekStart("2027-01-03")).toBe("2026-12-28");
  });

  it("a stretch has ended when its last day is today or before", () => {
    expect(
      stretchHasEnded({ periodStart: "2026-12-28", periodEnd: "2027-01-03" }, "2027-01-03"),
    ).toBe(true);
    expect(
      stretchHasEnded({ periodStart: "2026-12-29", periodEnd: "2027-01-04" }, "2027-01-03"),
    ).toBe(false);
  });
});

describe("formatHoursStretch", () => {
  it("names a whole month by its name", () => {
    expect(formatHoursStretch("2026-12-01", "2026-12-31")).toBe("December 2026");
  });

  it("names a week by its first and last day, the year once in the same year", () => {
    expect(formatHoursStretch("2026-12-07", "2026-12-13")).toBe("7 Dec to 13 Dec 2026");
    expect(formatHoursStretch("2026-12-28", "2027-01-03")).toBe("28 Dec 2026 to 3 Jan 2027");
  });

  it("does not call a part month a month", () => {
    expect(formatHoursStretch("2026-12-01", "2026-12-07")).toBe("1 Dec to 7 Dec 2026");
    expect(formatHoursStretch("2026-12-25", "2026-12-31")).toBe("25 Dec to 31 Dec 2026");
  });
});
