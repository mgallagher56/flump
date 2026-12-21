import { describe, expect, it } from "vite-plus/test";
import {
  calculatedMortgageInterest,
  calculatedSavingsInterest,
  grossRentalYieldPct,
} from "./calculated-tax-figures.js";
import { daysInMonth, ratePeriodsProblem } from "./mortgage-rate-periods.js";
import { calculateUKTax } from "./tax-calculator.js";
import type { TaxRecordFields } from "./tax-calculator.js";

/**
 * "Calculated" figures offered for the user to confirm into a tax record (owner decision 5,
 * audit slice 7). Each is an estimate:
 * - Mortgage interest: each month of the tax year, the month's recorded balance x the yearly
 *   rate / 12, the rule the check-in's calculated balance uses (mortgage.ts amortiseOneMonth).
 *   A month with no record takes the latest earlier record; months before the first record are
 *   not counted (the loan was not held). Only interest counts, never capital (ITTOIA 2005
 *   s.272B(5)). Borrowing used for anything but the let property does not count (s.272B(2)); an
 *   account balance cannot show that.
 * - Savings interest: the month's balance x the monthly rate that compounds to the AER
 *   ((1 + AER)^(1/12) - 1, savings-interest.ts monthlyRateFromAer), at the person's share. Interest
 *   is taxed in the year it is paid or credited (ITTOIA 2005 s.370; HMRC SAIM2440), so an
 *   account that pays yearly may be taxed in another year.
 */

const TAX_YEAR = "2026/27";
/** Every month of 2026/27 at one balance (stored as a liability, so negative). */
const everyMonth = (value: number) => [
  ...[4, 5, 6, 7, 8, 9, 10, 11, 12].map((month) => ({ year: 2026, month, value })),
  ...[1, 2, 3].map((month) => ({ year: 2027, month, value })),
];

/** A rate period for the saving rule's tests. */
const p = (startDate: string, endDate: string, ratePct = 3) => ({ startDate, endDate, ratePct });

describe("calculatedMortgageInterest", () => {
  it("interest-only 150,000 at 4.5% for the whole year: 6,750", () => {
    // 12 x 150,000 x 4.5% / 12 = 12 x 562.50 = 6,750.
    expect(
      calculatedMortgageInterest({
        taxYear: TAX_YEAR,
        ratePct: 4.5,
        balances: everyMonth(-150_000),
      }),
    ).toEqual({ amount: 6750, monthsCounted: 12, usesRatePeriods: false, usesAccountRate: true });
  });

  it("a repayment loan counts only the interest on each month's falling balance", () => {
    // 200,000 in April, 500 less each month: 200,000, 199,500, ..., 194,500.
    // Sum of balances: 12 x 200,000 - 500 x (0 + 1 + ... + 11) = 2,400,000 - 33,000 = 2,367,000.
    // At 5%: 2,367,000 x 5% / 12 = 9,862.50. The capital repaid (6,000) does not count.
    const balances = everyMonth(0).map((b, i) => ({ ...b, value: -(200_000 - 500 * i) }));
    expect(calculatedMortgageInterest({ taxYear: TAX_YEAR, ratePct: 5, balances })).toEqual({
      amount: 9862.5,
      monthsCounted: 12,
      usesRatePeriods: false,
      usesAccountRate: true,
    });
  });

  it("skips a recorded month whose balance is not a number", () => {
    // October's 120,000 at 6% carries through: December's unreadable record is left out, so
    // October to March is 6 months of 120,000 x 6% / 12 = 600, so 3,600.
    const balances = [
      { year: 2026, month: 10, value: -120_000 },
      { year: 2026, month: 12, value: "not a number" },
    ];
    expect(calculatedMortgageInterest({ taxYear: TAX_YEAR, ratePct: 6, balances })).toEqual({
      amount: 3600,
      monthsCounted: 6,
      usesRatePeriods: false,
      usesAccountRate: true,
    });
  });

  it("a loan taken out in October counts six months", () => {
    // Interest-only 120,000 at 6%, first recorded in October 2026: October to March is 6 months
    // of 120,000 x 6% / 12 = 600, so 3,600.
    const balances = [{ year: 2026, month: 10, value: -120_000 }];
    expect(calculatedMortgageInterest({ taxYear: TAX_YEAR, ratePct: 6, balances })).toEqual({
      amount: 3600,
      monthsCounted: 6,
      usesRatePeriods: false,
      usesAccountRate: true,
    });
  });

  it("carries the latest balance into months with no record, including one from before the year", () => {
    // One record in March 2026 (the year before) of 150,000: every month of 2026/27 uses it.
    const balances = [{ year: 2026, month: 3, value: -150_000 }];
    expect(calculatedMortgageInterest({ taxYear: TAX_YEAR, ratePct: 4.5, balances })?.amount).toBe(
      6750,
    );
  });

  it("cannot be worked out with no rate or no balance", () => {
    expect(
      calculatedMortgageInterest({ taxYear: TAX_YEAR, ratePct: null, balances: everyMonth(-1) }),
    ).toBeNull();
    expect(calculatedMortgageInterest({ taxYear: TAX_YEAR, ratePct: 4, balances: [] })).toBeNull();
  });

  describe("a rate change during the year (rate periods, prorated by days)", () => {
    it("a fix ending on 30 September: 6 months at 2% and 6 at 5%", () => {
      // Interest-only 150,000. April to September at 2%: 6 x 150,000 x 2% / 12 = 6 x 250 = 1,500.
      // October to March at the account's 5%: 6 x 150,000 x 5% / 12 = 6 x 625 = 3,750.
      // 1,500 + 3,750 = 5,250. At the single 5% rate it would be 7,500.
      expect(
        calculatedMortgageInterest({
          taxYear: TAX_YEAR,
          ratePct: 5,
          balances: everyMonth(-150_000),
          ratePeriods: [{ startDate: "2021-10-01", endDate: "2026-09-30", ratePct: 2 }],
        }),
      ).toEqual({
        amount: 5250,
        monthsCounted: 12,
        usesRatePeriods: true,
        usesAccountRate: true,
      });
    });

    it("a change part-way through a month is prorated by days", () => {
      // 120,000 all year at the account's 6%, except 4% from 1 to 10 June 2026 (10 of 30 days).
      // June's rate: (10 x 4 + 20 x 6) / 30 = 160 / 30 = 5.3333...%.
      // June: 120,000 x 5.3333% / 12 = 533.33. The other 11 months: 120,000 x 6% / 12 = 600 each,
      // 6,600. Total 6,600 + 533.333 = 7,133.33.
      expect(
        calculatedMortgageInterest({
          taxYear: TAX_YEAR,
          ratePct: 6,
          balances: everyMonth(-120_000),
          ratePeriods: [{ startDate: "2026-06-01", endDate: "2026-06-10", ratePct: 4 }],
        }),
      ).toEqual({
        amount: 7133.33,
        monthsCounted: 12,
        usesRatePeriods: true,
        usesAccountRate: true,
      });
    });

    it("two periods cover the whole year with no account rate", () => {
      // 100,000. 3% from 1 April 2026 (the first day of the first counted month) to 31 December 2026,
      // 4.8% from 1 January 2027. April to December: 9 x 100,000 x 3% / 12 = 9 x 250 = 2,250.
      // January to March: 3 x 100,000 x 4.8% / 12 = 3 x 400 = 1,200. Total 3,450.
      // April counts whole: the year's months run April to March (balances are monthly).
      expect(
        calculatedMortgageInterest({
          taxYear: TAX_YEAR,
          ratePct: null,
          balances: everyMonth(-100_000),
          ratePeriods: [
            { startDate: "2026-04-01", endDate: "2026-12-31", ratePct: 3 },
            { startDate: "2027-01-01", endDate: "2030-01-01", ratePct: 4.8 },
          ],
        }),
      ).toEqual({
        amount: 3450,
        monthsCounted: 12,
        usesRatePeriods: true,
        usesAccountRate: false,
      });
    });

    it("cannot be worked out when a counted day has no rate at all", () => {
      // No account rate and a period ending 30 June: July onwards has no rate.
      expect(
        calculatedMortgageInterest({
          taxYear: TAX_YEAR,
          ratePct: null,
          balances: everyMonth(-100_000),
          ratePeriods: [{ startDate: "2026-04-01", endDate: "2026-06-30", ratePct: 3 }],
        }),
      ).toBeNull();
    });

    it("a period outside the year changes nothing", () => {
      // 2020's period covers no day of 2026/27: 6,750 as at 4.5% all year, not marked as used.
      expect(
        calculatedMortgageInterest({
          taxYear: TAX_YEAR,
          ratePct: 4.5,
          balances: everyMonth(-150_000),
          ratePeriods: [{ startDate: "2020-01-01", endDate: "2020-12-31", ratePct: 1 }],
        }),
      ).toEqual({ amount: 6750, monthsCounted: 12, usesRatePeriods: false, usesAccountRate: true });
    });

    it("a period in a month before the loan was recorded is not counted", () => {
      // Loan first recorded October 2026 at 120,000; a 1% period in May cannot count (no balance).
      // October to March at 6%: 6 x 600 = 3,600.
      expect(
        calculatedMortgageInterest({
          taxYear: TAX_YEAR,
          ratePct: 6,
          balances: [{ year: 2026, month: 10, value: -120_000 }],
          ratePeriods: [{ startDate: "2026-05-01", endDate: "2026-05-31", ratePct: 1 }],
        }),
      ).toEqual({ amount: 3600, monthsCounted: 6, usesRatePeriods: false, usesAccountRate: true });
    });

    it("counts both ends of a period: a one-day period on the last day of February 2028", () => {
      // 2027/28, 100,000, account rate 0%, 29 Feb 2028 at 29% (a leap day): February's rate is
      // 29 / 29 days = 1%, so 100,000 x 1% / 12 = 83.33. Every other month is 0.
      expect(
        calculatedMortgageInterest({
          taxYear: "2027/28",
          ratePct: 0,
          balances: [{ year: 2027, month: 4, value: -100_000 }],
          ratePeriods: [{ startDate: "2028-02-29", endDate: "2028-02-29", ratePct: 29 }],
        }),
      ).toEqual({
        amount: 83.33,
        monthsCounted: 12,
        usesRatePeriods: true,
        usesAccountRate: true,
      });
    });

    it("refuses periods that break the saving rule", () => {
      expect(
        calculatedMortgageInterest({
          taxYear: TAX_YEAR,
          ratePct: 4,
          balances: everyMonth(-1000),
          ratePeriods: [{ startDate: "2026-06-02", endDate: "2026-06-01", ratePct: 3 }],
        }),
      ).toBeNull();
    });
  });

  describe("ratePeriodsProblem", () => {
    it("accepts none, one, a one-day period and periods that meet without sharing a day", () => {
      expect(ratePeriodsProblem([])).toBeNull();
      expect(ratePeriodsProblem([p("2026-01-01", "2026-01-01")])).toBeNull();
      expect(
        ratePeriodsProblem([p("2027-01-01", "2027-12-31"), p("2026-01-01", "2026-12-31")]),
      ).toBeNull();
    });
    it("names each fault", () => {
      expect(ratePeriodsProblem([p("2026-02-30", "2026-03-01")])).toBe("date");
      expect(ratePeriodsProblem([p("2026-01-01", "26-03-01")])).toBe("date");
      expect(ratePeriodsProblem([p("2026-01-02", "2026-01-01")])).toBe("order");
      expect(ratePeriodsProblem([p("2026-01-01", "2026-01-02", -0.01)])).toBe("rate");
      expect(ratePeriodsProblem([p("2026-01-01", "2026-01-02", 100.01)])).toBe("rate");
      expect(ratePeriodsProblem([p("2026-01-01", "2026-01-02", 100)])).toBeNull();
      // Sharing one day (31 Dec) is an overlap.
      expect(
        ratePeriodsProblem([p("2026-01-01", "2026-12-31"), p("2026-12-31", "2027-06-30")]),
      ).toBe("overlap");
    });
  });

  it("daysInMonth follows the Gregorian leap rule", () => {
    expect([2024, 2026, 2100, 2000].map((y) => daysInMonth(y, 2))).toEqual([29, 28, 28, 29]);
    expect([1, 4, 6, 9, 11, 12].map((m) => daysInMonth(2026, m))).toEqual([31, 30, 30, 30, 30, 31]);
  });

  it("feeds the credit: 6,750 at a 50% share is a credit of 675; sole it is 1,350", () => {
    // Salary 30,000; rent 20,000 less 2,000 of costs. Sole: credit 20% x 6,750 = 1,350 (profit
    // 18,000 and income above the allowance are larger). At 50%: 20% x 3,375 = 675.
    const rec = (category: string, amount: number): TaxRecordFields => ({
      id: category,
      type: category === "rental_income" ? "income" : "expense",
      source: "rental",
      category,
      name: category,
      amount,
      frequency: "annual",
      date: "2026-06-06",
      endDate: null,
      notes: null,
    });
    const interest = calculatedMortgageInterest({
      taxYear: TAX_YEAR,
      ratePct: 4.5,
      balances: everyMonth(-150_000),
    });
    const records = [
      rec("rental_income", 20_000),
      rec("repairs_maintenance", 2000),
      rec("mortgage_interest", interest?.amount ?? 0),
    ];
    expect(calculateUKTax(TAX_YEAR, records, 30_000, 100).rentalPropertyTaxCredit).toBe(1350);
    expect(calculateUKTax(TAX_YEAR, records, 30_000, 50).rentalPropertyTaxCredit).toBe(675);
  });

  it("gives no credit when the property allowance beats claiming costs", () => {
    // Rent 900 with 300 of calculated interest: rent of 1,000 or less is covered by the property
    // allowance (ITTOIA 2005 s.783B(3)), which cannot be combined with the credit (s.783BL).
    // Salary 30,000. Tax on the rent 0, credit 0.
    const records: Array<TaxRecordFields> = [
      {
        id: "r",
        type: "income",
        source: "rental",
        category: "rental_income",
        name: "Rent",
        amount: 900,
        frequency: "annual",
        date: "2026-06-06",
        endDate: null,
        notes: null,
      },
      {
        id: "i",
        type: "expense",
        source: "rental",
        category: "mortgage_interest",
        name: "Interest",
        amount: 300,
        frequency: "annual",
        date: "2026-06-06",
        endDate: null,
        notes: null,
      },
    ];
    const r = calculateUKTax(TAX_YEAR, records, 30_000, 100);
    expect(r.rentalPropertyTaxCredit).toBe(0);
    expect(r.rentalPropertyTaxDueAfterCredit).toBe(0);
  });

  it("is capped at income above the allowance, and the rest carries forward", () => {
    // No salary; rent 18,000 less 2,000 of costs (profit 16,000); calculated interest 5,000.
    // Income above the allowance: 16,000 - 12,570 = 3,430. Credit 20% x 3,430 = 686;
    // 5,000 - 3,430 = 1,570 carries forward (ITTOIA 2005 s.274AA(3), (4), (6)).
    const rec = (category: string, amount: number): TaxRecordFields => ({
      id: category,
      type: category === "rental_income" ? "income" : "expense",
      source: "rental",
      category,
      name: category,
      amount,
      frequency: "annual",
      date: "2026-06-06",
      endDate: null,
      notes: null,
    });
    const r = calculateUKTax(
      TAX_YEAR,
      [
        rec("rental_income", 18_000),
        rec("repairs_maintenance", 2000),
        rec("mortgage_interest", 5000),
      ],
      0,
      100,
    );
    expect(r.rentalPropertyTaxCredit).toBe(686);
    expect(r.financeCostsCarriedForward).toBe(1570);
  });
});

describe("calculatedSavingsInterest", () => {
  it("20,000 at 4% AER for the whole year, sole: 785.70", () => {
    // Monthly rate (1.04)^(1/12) - 1: ln 1.04 = 0.0392207, / 12 = 0.00326839,
    // e^x = 1.00327374. 20,000 x 0.00327374 = 65.4748 a month, x 12 = 785.70 to the penny.
    expect(
      calculatedSavingsInterest({
        taxYear: TAX_YEAR,
        aerPct: 4,
        balances: everyMonth(20_000),
        sharePercent: 100,
      }),
    ).toEqual({ amount: 785.7, monthsCounted: 12 });
  });

  it("a joint account at 50% counts half: 392.85", () => {
    expect(
      calculatedSavingsInterest({
        taxYear: TAX_YEAR,
        aerPct: 4,
        balances: everyMonth(20_000),
        sharePercent: 50,
      })?.amount,
    ).toBe(392.85);
  });

  it("cannot be worked out with no rate", () => {
    expect(
      calculatedSavingsInterest({
        taxYear: TAX_YEAR,
        aerPct: null,
        balances: everyMonth(20_000),
        sharePercent: 100,
      }),
    ).toBeNull();
  });
});

describe("grossRentalYieldPct", () => {
  it("rent for the year over the property's value", () => {
    // 1,150 a month for the year is 13,800; 13,800 / 230,000 = 6.0%.
    expect(grossRentalYieldPct({ rentForYear: 13_800, propertyValue: 230_000 })).toBeCloseTo(6, 6);
  });

  it("is not shown with no rent or no value", () => {
    expect(grossRentalYieldPct({ rentForYear: 0, propertyValue: 230_000 })).toBeNull();
    expect(grossRentalYieldPct({ rentForYear: 13_800, propertyValue: 0 })).toBeNull();
  });
});
