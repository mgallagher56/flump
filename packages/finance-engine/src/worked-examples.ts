/**
 * The worked examples on the marketing site's "How we check our figures" page (owner, 22 December
 * 2026). Data only, with no import, so a page can show it without loading the engine. Each figure
 * was worked out from the published rates in the comment above it, and `worked-examples.test.ts`
 * runs the engine on every `input` and holds the whole `figures` object to it: change one without
 * the other and the test fails, so the page cannot drift from the engine.
 *
 * Every person is invented. All figures are in pounds, for a whole tax year unless they say weekly.
 */
export const WORKED_EXAMPLES_TAX_YEAR = "2026/27";

export const WORKED_EXAMPLES = {
  /**
   * £4,000 more pay, all of it inside the 20% band and above both the National Insurance and Plan 2
   * thresholds: 4,000 x 20% = 800, x 8% = 320, x 9% = 360. 4,000 - 800 - 320 - 360 = 2,520.
   */
  payRise: {
    input: { salaryBefore: 32_000, salaryAfter: 36_000 },
    rates: { incomeTaxPercent: 20, nationalInsurancePercent: 8, studentLoanPercent: 9 },
    figures: {
      extraPay: 4000,
      incomeTax: 800,
      nationalInsurance: 320,
      studentLoan: 360,
      kept: 2520,
    },
  },
  /**
   * Profit 9,000 - 2,500 = 6,500. The job (28,000) has used the whole Personal Allowance and 28,000 +
   * 6,500 = 34,500 stays under 50,270, so 6,500 x 20% = 1,300. The profit is under the 12,570 where
   * Class 4 starts, so none is due. The bill is over 1,000 and PAYE (3,086) is under 80% of the
   * whole 4,386, so two payments on account of half the bill follow: 1,300 + 650 in January, 650 in
   * July, the 31st of each after the tax year ends on 5 April 2027.
   */
  sideBusiness: {
    input: { salary: 28_000, income: 9000, costs: 2500 },
    rates: { incomeTaxPercent: 20, class4StartsAt: 12_570 },
    figures: {
      profit: 6500,
      incomeTax: 1300,
      class4: 0,
      bill: 1300,
      paymentOnAccount: 650,
      januaryPayment: 1950,
      julyPayment: 650,
      januaryDate: "2028-01-31",
      julyDate: "2028-07-31",
    },
  },
  /**
   * Taxed profit 12,000 - 2,000 = 10,000 (the interest does not come off). On top of 45,000, 5,270
   * reaches 50,270 and is taxed at 20% (1,054); the other 4,730 at 40% (1,892). 1,054 + 1,892 = 2,946.
   * Less 20% of the 5,000 interest (1,000) = 1,946. Money left: 12,000 - 2,000 - 5,000 - 1,946 = 3,054.
   */
  landlord: {
    input: { salary: 45_000, rent: 12_000, costs: 2000, mortgageInterest: 5000 },
    rates: { basicPercent: 20, higherPercent: 40, higherRateStartsAt: 50_270, reliefPercent: 20 },
    figures: {
      taxedProfit: 10_000,
      profitAtBasicRate: 5270,
      taxAtBasicRate: 1054,
      profitAtHigherRate: 4730,
      taxAtHigherRate: 1892,
      taxBeforeRelief: 2946,
      relief: 1000,
      tax: 1946,
      leftOver: 3054,
    },
  },
  /**
   * 27.05 + 17.90 = 44.95 a week. 2026/27 holds 53 Mondays, the day Child Benefit is counted from:
   * 44.95 x 53 = 2,382.35. The higher income is 6,000 over 60,000: 6,000 / 200 = 30%. The charge is
   * worked out on whole pounds: 2,382 x 30% = 714.60, rounded down to 714. 2,382.35 - 714 = 1,668.35.
   */
  childBenefit: {
    input: { incomeGetsPayments: 30_000, incomePartner: 66_000, children: 2 },
    rates: {
      eldestWeekly: 27.05,
      otherWeekly: 17.9,
      weeks: 53,
      chargeStartsAt: 60_000,
      chargeStep: 200,
    },
    figures: { benefit: 2382.35, chargePercent: 30, charge: 714, leftOver: 1668.35 },
  },
  /**
   * A quarter of each 20,000 is tax-free: 5,000, so 15,000 is taxed. Before the State Pension:
   * (15,000 - 12,570) x 20% = 486; 20,000 - 486 = 19,514. From 67, with the full new State Pension of
   * 241.30 x 52 = 12,547.60: 15,000 + 12,547.60 = 27,547.60; (27,547.60 - 12,570) x 20% = 2,995.52;
   * 20,000 + 12,547.60 - 2,995.52 = 29,552.08.
   */
  retirement: {
    input: { stopAge: 60, statePensionAge: 67, fromPension: 20_000 },
    rates: { taxFreePercent: 25, incomeTaxPercent: 20, statePensionWeekly: 241.3 },
    before: { taxFree: 5000, statePension: 0, taxed: 15_000, incomeTax: 486, leftOver: 19_514 },
    after: {
      taxFree: 5000,
      statePension: 12_547.6,
      taxed: 27_547.6,
      incomeTax: 2995.52,
      leftOver: 29_552.08,
    },
  },
  /**
   * National Insurance is the same in both: (40,000 - 12,570) x 8% = 2,194.40.
   * England: (40,000 - 12,570) x 20% = 5,486. 40,000 - 5,486 - 2,194.40 = 32,319.60.
   * Scotland: 3,967 x 19% = 753.73, 12,989 x 20% = 2,597.80, 10,474 x 21% = 2,199.54, together
   * 5,551.07. 40,000 - 5,551.07 - 2,194.40 = 32,254.53.
   */
  scotland: {
    input: { salary: 40_000 },
    england: { incomeTax: 5486, nationalInsurance: 2194.4, takeHome: 32_319.6 },
    scotland: { incomeTax: 5551.07, nationalInsurance: 2194.4, takeHome: 32_254.53 },
  },
} as const;
