/**
 * Month steps of the debt payoff schedule for start dates on London days 29 to 31.
 *
 * The rule: schedule month n falls on the London start date plus n calendar months, stepped from
 * the start (the anchor) each time, with the day clamped to the last day of a shorter month.
 * So a schedule starting on 31 January runs 28 (or 29) February, 31 March, 30 April, 31 May:
 * every calendar month once, in order. Chaining "plus one month" from the previous month's date
 * instead lets 31 January overflow to 3 March, so February is skipped and every later label is a
 * month late.
 *
 * Most cases use one card: £600 at 0% APR, minimum £100, no extra. 600 / 100 = 6 payments, no
 * interest, so the schedule has 6 months and is paid off in the 6th month after the start.
 */
import { describe, expect, it } from "vite-plus/test";
import { analyzePromoCliff, calculateDebtSchedule } from "./debt-payoff.js";
import type { DebtItem } from "./types.js";

const CARD: DebtItem = {
  id: "card",
  name: "Card",
  balanceGbp: 600,
  interestRateApr: 0,
  minimumPaymentGbp: 100,
};

function schedule(referenceDate: Date, debts: Array<DebtItem> = [CARD]) {
  return calculateDebtSchedule(debts, 0, "AVALANCHE", { referenceDate });
}

/** London noon on a London calendar date, as an instant. */
function londonNoon(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00Z`);
}

describe("debt schedule month steps from London days 29 to 31", () => {
  // Each case: London start date, the 6 schedule months worked by hand, the payoff month.
  const cases: Array<[string, Array<string>, string]> = [
    // January into a 28-day February (2026 is not a leap year).
    ["2026-01-29", ["2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07"], "July 2026"],
    ["2026-01-30", ["2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07"], "July 2026"],
    ["2026-01-31", ["2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07"], "July 2026"],
    // January into a 29-day February (2028 is a leap year).
    ["2028-01-29", ["2028-02", "2028-03", "2028-04", "2028-05", "2028-06", "2028-07"], "July 2028"],
    ["2028-01-30", ["2028-02", "2028-03", "2028-04", "2028-05", "2028-06", "2028-07"], "July 2028"],
    ["2028-01-31", ["2028-02", "2028-03", "2028-04", "2028-05", "2028-06", "2028-07"], "July 2028"],
    // 31-day months into 30-day months.
    [
      "2026-03-31",
      ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"],
      "September 2026",
    ],
    [
      "2026-05-31",
      ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"],
      "November 2026",
    ],
    [
      "2026-08-31",
      ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"],
      "February 2027",
    ],
    [
      "2026-10-31",
      ["2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04"],
      "April 2027",
    ],
    // 30-day months, and a 31 December start that rolls the year and meets February.
    [
      "2026-04-30",
      ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"],
      "October 2026",
    ],
    ["2026-11-30", ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05"], "May 2027"],
    ["2026-12-31", ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"], "June 2027"],
    // A 29 February start in a leap year.
    [
      "2028-02-29",
      ["2028-03", "2028-04", "2028-05", "2028-06", "2028-07", "2028-08"],
      "August 2028",
    ],
  ];

  it.each(cases)("starting %s lists every month once, in order", (start, months, payoff) => {
    const res = schedule(londonNoon(start));
    expect(res.schedule.map((m) => m.calendarDate)).toEqual(months);
    expect(res.schedule.map((m) => m.monthIndex)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(res.monthsToPayoff).toBe(6);
    expect(res.debtFreeDate).toBe(payoff);
  });

  // Starts at London midnight either side of a clock change. BST began at 01:00 GMT on
  // 29 March 2026 and ends at 01:00 GMT (02:00 BST) on 31 October 2027.
  const clockChangeCases: Array<[string, string, Array<string>, string]> = [
    // 00:00 London on 29 March 2026 is 00:00 GMT, before the change.
    [
      "2026-03-29T00:00:00Z",
      "29 March 2026, before BST starts",
      ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"],
      "September 2026",
    ],
    // 00:00 London on 31 March 2026 is 23:00 UTC on 30 March, after the change.
    [
      "2026-03-30T23:00:00Z",
      "31 March 2026, after BST starts",
      ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"],
      "September 2026",
    ],
    // 00:00 London on 30 October 2027 is 23:00 UTC on 29 October, before BST ends.
    [
      "2027-10-29T23:00:00Z",
      "30 October 2027, before BST ends",
      ["2027-11", "2027-12", "2028-01", "2028-02", "2028-03", "2028-04"],
      "April 2028",
    ],
    // 00:00 London on 31 October 2027 is 23:00 UTC on 30 October, BST until 01:00 GMT.
    [
      "2027-10-30T23:00:00Z",
      "31 October 2027, the day BST ends",
      ["2027-11", "2027-12", "2028-01", "2028-02", "2028-03", "2028-04"],
      "April 2028",
    ],
    // 00:00 London on 1 November 2027 is 00:00 GMT, after the change: a day-1 start.
    [
      "2027-11-01T00:00:00Z",
      "1 November 2027, after BST ends",
      ["2027-12", "2028-01", "2028-02", "2028-03", "2028-04", "2028-05"],
      "May 2028",
    ],
  ];

  it.each(clockChangeCases)(
    "starting at %s (%s) lists every month once",
    (iso, _, months, payoff) => {
      const res = schedule(new Date(iso));
      expect(res.schedule.map((m) => m.calendarDate)).toEqual(months);
      expect(res.monthsToPayoff).toBe(6);
      expect(res.debtFreeDate).toBe(payoff);
    },
  );

  it("keeps every month over a long schedule from 31 January", () => {
    // £3,000 at 0%, minimum £100: 30 payments, February 2026 to July 2028, no gap or repeat.
    // Month n is (January 2026 + n): year 2026 + floor(n / 12), month 1 + n mod 12.
    const res = schedule(londonNoon("2026-01-31"), [{ ...CARD, balanceGbp: 3000 }]);
    const expected = Array.from({ length: 30 }, (_, i) => {
      const n = i + 1;
      return `${2026 + Math.floor(n / 12)}-${String(1 + (n % 12)).padStart(2, "0")}`;
    });
    expect(res.schedule.map((m) => m.calendarDate)).toEqual(expected);
    expect(res.debtFreeDate).toBe("July 2028");
  });

  it("starts the five-year projection in the month after the payoff month", () => {
    // Paid off July 2026 (6 months from 31 January), so the projection runs August 2026 for
    // 60 months, to July 2031.
    const res = schedule(londonNoon("2026-01-31"));
    expect(res.crossoverProjection[0]?.calendarDate).toBe("2026-08");
    expect(res.crossoverProjection[59]?.calendarDate).toBe("2031-07");
  });

  it("starts the projection in the next month when there is no debt on 31 January", () => {
    const res = calculateDebtSchedule([], 100, "AVALANCHE", {
      referenceDate: londonNoon("2026-01-31"),
    });
    // 31 January plus 1 month is 28 February; plus 2 is 31 March.
    expect(res.crossoverProjection.slice(0, 3).map((m) => m.calendarDate)).toEqual([
      "2026-02",
      "2026-03",
      "2026-04",
    ]);
  });
});

describe("0% deal end in a schedule starting on London day 31", () => {
  // £1,200 card, 0% until 1 March 2026, then 24% APR (2% a month), minimum £100.
  // Start 31 January 2026. Month 1 falls on 28 February, before the deal ends: no interest.
  // Month 2 falls on 31 March, after it: interest from month 2.
  //   M1: interest 0; 1,200 - 100 = 1,100
  //   M2: interest 1,100 x 2% = 22.00; 1,122 - 100 = 1,022
  //   M3: interest 1,022 x 2% = 20.44; 1,042.44 - 100 = 942.44
  // Chained month steps put month 1 on 3 March, after the deal ends, and charged
  // 1,200 x 2% = 24.00 in month 1, labelled March.
  const PROMO: DebtItem = {
    id: "promo",
    name: "Balance transfer",
    balanceGbp: 1200,
    interestRateApr: 0,
    minimumPaymentGbp: 100,
    promoAprExpiryDate: "2026-03-01",
    revertApr: 24,
  };

  it("charges no interest in the February month, then the revert rate from March", () => {
    const res = schedule(londonNoon("2026-01-31"), [PROMO]);
    const first3 = res.schedule.slice(0, 3);
    expect(first3.map((m) => m.calendarDate)).toEqual(["2026-02", "2026-03", "2026-04"]);
    expect(first3.map((m) => m.totalInterestGbp)).toEqual([0, 22, 20.44]);
    expect(first3.map((m) => m.remainingDebtGbp)).toEqual([1100, 1022, 942.44]);
  });

  it("treats the month that falls on the end date itself as after the deal", () => {
    // 0% until 28 February 2026: month 1 falls on 28 February, so it is charged
    // 1,200 x 2% = 24.00; 1,224 - 100 = 1,124.
    const res = schedule(londonNoon("2026-01-31"), [
      { ...PROMO, promoAprExpiryDate: "2026-02-28" },
    ]);
    expect(res.schedule[0]?.totalInterestGbp).toBe(24);
    expect(res.schedule[0]?.remainingDebtGbp).toBe(1124);
  });
});

describe("analyzePromoCliff payoff month from London day 31", () => {
  it("puts a payoff 1 month after 31 January in February", () => {
    const alert = analyzePromoCliff(
      { ...CARD, promoAprExpiryDate: "2026-06-01" },
      1,
      londonNoon("2026-01-31"),
    );
    expect(alert?.projectedPayoffDate).toBe("February 2026");
  });

  it("puts a payoff 1 month after 31 March in April", () => {
    const alert = analyzePromoCliff(
      { ...CARD, promoAprExpiryDate: "2026-12-01" },
      1,
      new Date("2026-03-30T23:30:00Z"), // 00:30 BST on 31 March
    );
    expect(alert?.projectedPayoffDate).toBe("April 2026");
  });
});

describe("schedules starting on London days 1 to 28 are unchanged", () => {
  // The month for day d of the start month is the start month plus n, on day d: no clamping
  // applies, so the labels are the same as before. Interest depends on dates only through the
  // 0% deal end, so the sweep uses a deal ending on the 15th of the third month after the start.
  // For a start on day d: month 3 falls on day d of that month, so it is charged from month 3
  // when d >= 15 and from month 4 when d < 15.
  // £1,200, 0% then 24% (2% a month), minimum £100:
  //   d >= 15: M1 1,100, M2 1,000, M3 1,000 x 2% = 20.00, 1,020 - 100 = 920
  //   d < 15:  M3 has no interest, 900; M4 900 x 2% = 18.00
  const PROMO: DebtItem = {
    id: "promo",
    name: "Balance transfer",
    balanceGbp: 1200,
    interestRateApr: 0,
    minimumPaymentGbp: 100,
    revertApr: 24,
  };
  // A month in each season, at three times of day (00:30 London, noon, 23:30 London). BST runs
  // from 29 March to 25 October 2026, so October stops at day 24: every October start below is
  // wholly in BST and every January start wholly in GMT.
  const starts: Array<string> = [];
  for (const ym of ["2026-01", "2026-04", "2026-07", "2026-10"]) {
    const lastDay = ym === "2026-10" ? 24 : 28;
    for (let d = 1; d <= lastDay; d++) {
      starts.push(`${ym}-${String(d).padStart(2, "0")}`);
    }
  }

  it.each(starts)("starting %s: labels and the deal-end month follow the start day", (start) => {
    const [y, m, d] = start.split("-").map(Number) as [number, number, number];
    const monthKey = (n: number) => {
      const total = m - 1 + n;
      return `${y + Math.floor(total / 12)}-${String(1 + (total % 12)).padStart(2, "0")}`;
    };
    const expiry = `${monthKey(3)}-15`;
    for (const time of ["00:30", "12:00", "23:30"]) {
      // London is UTC+1 in the April, July and October starts, so 00:30 London is 23:30 UTC the
      // day before.
      const bst = m !== 1;
      const london = new Date(`${start}T${time}:00Z`);
      const instant = bst ? new Date(london.getTime() - 3_600_000) : london;
      const res = schedule(instant, [{ ...PROMO, promoAprExpiryDate: expiry }]);
      expect(res.schedule.map((s) => s.calendarDate)).toEqual(
        Array.from({ length: res.schedule.length }, (_, i) => monthKey(i + 1)),
      );
      const interest = res.schedule.map((s) => s.totalInterestGbp);
      if (d >= 15) {
        expect(interest.slice(0, 3)).toEqual([0, 0, 20]);
        expect(res.schedule[2]?.remainingDebtGbp).toBe(920);
      } else {
        expect(interest.slice(0, 4)).toEqual([0, 0, 0, 18]);
        expect(res.schedule[2]?.remainingDebtGbp).toBe(900);
      }
    }
  });
});
