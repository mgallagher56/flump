/**
 * taxRules.ts
 *
 * Centralised UK tax rules data for all supported tax years (the UK is the only supported country).
 *
 * IMPORTANT: This file provides reference data for indicative tax estimate
 * calculations only. See TAX_DISCLAIMER below.
 *
 * Scope:
 *   - United Kingdom – England, Wales & Northern Ireland (EWNI)
 *   - United Kingdom – Scotland (Scottish Income Tax rates differ from EWNI)
 *
 * Tax year notation:
 *   - UK uses "YYYY/YY"   e.g. "2024/25" (6 April to 5 April)
 *
 * Last data update: June 2025
 * Sources:
 *   - UK: HMRC (gov.uk/government/collections/tax-rates-and-allowances)
 *   - Scotland: Revenue Scotland / Scottish Government budget documents
 */

import { SUPPORTED_UK_TAX_YEARS } from "./types.js";
import { getUkTaxYearContext } from "./uk-tax-year-calendar.js";

// ---------------------------------------------------------------------------
// Legal Disclaimer
// ---------------------------------------------------------------------------

export const TAX_DISCLAIMER = {
  /**
   * Short one-line version — suitable for inline notices.
   */
  short:
    "Figures are estimates for guidance only. Always consult official guidance or a qualified adviser.",

  /**
   * Full legal disclaimer — render on all tax calculation pages.
   */
  full: `Disclaimer — Indicative Figures Only

The tax figures shown on this platform are estimates provided for general guidance and informational purposes only. They are based on publicly available tax rules understood to be in effect at the time this software was last updated, which may not reflect the most recent legislation, emergency budget changes, HMRC guidance, or Revenue Commissioners (Ireland) guidance.

These calculations do not account for — and will give incorrect results if you have — any of the following: changes to your individual tax code; Marriage Allowance; Blind Person's Allowance; Gift Aid; pension carry-forward; Enterprise Investment Scheme (EIS) or Seed EIS reliefs; share scheme or employment-related securities income; non-domiciled or non-resident status; split-year treatment; income from trusts or estates; additional property surcharge; High Income Child Benefit Charge; tax treaty provisions; or any other personal circumstance that modifies your tax liability.

Scottish taxpayers are subject to Scottish Income Tax rates set by the Scottish Parliament, which differ from those applied in England, Wales and Northern Ireland. All UK users on this platform are currently assumed to be subject to England/Wales/Northern Ireland rates unless stated otherwise.

These figures should not be relied upon for making financial decisions, completing self-assessment tax returns, or any legal purpose. You should always consult a qualified tax adviser or accountant, or refer directly to official guidance:
  • HMRC: www.gov.uk/guidance/tax-rates-and-allowances
  • Scottish Government: www.mygov.scot/income-tax-rates

Flump is not a regulated financial or tax adviser. No liability is accepted for any loss or damages arising from reliance on these estimates.`,

  /**
   * Condensed version for mobile screens where vertical space is limited.
   */
  mobile: `These tax figures are estimates for guidance only. Rules used may be out of date. Do not rely on these figures for tax returns or financial decisions. Consult HMRC (gov.uk), Revenue (revenue.ie), or a qualified adviser for accurate figures. Flump accepts no liability for any loss from reliance on these estimates.`,
} as const;

// ---------------------------------------------------------------------------
// UK — England, Wales & Northern Ireland (EWNI) Income Tax
// ---------------------------------------------------------------------------

export interface UKEWNIIncomeTaxYear {
  /** Description of what this configuration covers */
  description: string;
  /** Personal allowance (tapers by £1 for every £2 above £100,000) */
  personalAllowance: number;
  /** Width of the basic-rate band after personal allowance */
  basicRateBandWidth: number;
  /** Basic income tax rate (20%) */
  basicRate: number;
  /**
   * Threshold at which the higher rate begins (personal allowance + basicRateBandWidth).
   * E.g. 12,570 + 37,700 = 50,270.
   */
  higherRateThreshold: number;
  /** Higher income tax rate (40%) */
  higherRate: number;
  /**
   * Taxable-income threshold (income after personal allowance) above which the additional
   * rate applies. Was £150,000 until 2022/23; reduced to £125,140 from 2023/24.
   */
  additionalRateThreshold: number;
  /** Additional income tax rate (45%) */
  additionalRate: number;
  /** Threshold above which personal allowance begins tapering */
  personalAllowanceTaperStart: number;
}

export const UK_EWNI_INCOME_TAX: Record<string, UKEWNIIncomeTaxYear> = {
  "2020/21": {
    description: "England, Wales and Northern Ireland, 2020/21",
    personalAllowance: 12_500,
    basicRateBandWidth: 37_500,
    basicRate: 0.2,
    higherRateThreshold: 50_000,
    higherRate: 0.4,
    additionalRateThreshold: 150_000,
    additionalRate: 0.45,
    personalAllowanceTaperStart: 100_000,
  },
  "2021/22": {
    description: "England, Wales and Northern Ireland, 2021/22",
    personalAllowance: 12_570,
    basicRateBandWidth: 37_700,
    basicRate: 0.2,
    higherRateThreshold: 50_270,
    higherRate: 0.4,
    additionalRateThreshold: 150_000,
    additionalRate: 0.45,
    personalAllowanceTaperStart: 100_000,
  },
  "2022/23": {
    description: "England, Wales and Northern Ireland, 2022/23",
    personalAllowance: 12_570,
    basicRateBandWidth: 37_700,
    basicRate: 0.2,
    higherRateThreshold: 50_270,
    higherRate: 0.4,
    additionalRateThreshold: 150_000,
    additionalRate: 0.45,
    personalAllowanceTaperStart: 100_000,
  },
  "2023/24": {
    description: "England, Wales and Northern Ireland, 2023/24",
    personalAllowance: 12_570,
    basicRateBandWidth: 37_700,
    basicRate: 0.2,
    higherRateThreshold: 50_270,
    higherRate: 0.4,
    additionalRateThreshold: 125_140,
    additionalRate: 0.45,
    personalAllowanceTaperStart: 100_000,
  },
  "2024/25": {
    description: "England, Wales and Northern Ireland, 2024/25",
    personalAllowance: 12_570,
    basicRateBandWidth: 37_700,
    basicRate: 0.2,
    higherRateThreshold: 50_270,
    higherRate: 0.4,
    additionalRateThreshold: 125_140,
    additionalRate: 0.45,
    personalAllowanceTaperStart: 100_000,
  },
  "2025/26": {
    description: "England, Wales and Northern Ireland, 2025/26",
    personalAllowance: 12_570,
    basicRateBandWidth: 37_700,
    basicRate: 0.2,
    higherRateThreshold: 50_270,
    higherRate: 0.4,
    additionalRateThreshold: 125_140,
    additionalRate: 0.45,
    personalAllowanceTaperStart: 100_000,
  },
  "2026/27": {
    description: "England, Wales and Northern Ireland, 2026/27",
    personalAllowance: 12_570,
    basicRateBandWidth: 37_700,
    basicRate: 0.2,
    higherRateThreshold: 50_270,
    higherRate: 0.4,
    additionalRateThreshold: 125_140,
    additionalRate: 0.45,
    personalAllowanceTaperStart: 100_000,
  },
  // Provisional (see PROVISIONAL_UK_TAX_YEARS). Allowance 12,570 and basic rate limit 37,700 are
  // enacted (FA 2021 s.5 as amended by FA 2026 s.10). The main rates 20/40/45 are announced: the
  // 2027/28 charge and main rates are in Finance Bill 2026-27 (Budget 2026 OOTLAR 1.3, Annex A).
  // Property and savings income take their own rates from 2027/28 (uk-tax-year.ts).
  "2027/28": {
    description: "England, Wales and Northern Ireland, 2027/28",
    personalAllowance: 12_570,
    basicRateBandWidth: 37_700,
    basicRate: 0.2,
    higherRateThreshold: 50_270,
    higherRate: 0.4,
    additionalRateThreshold: 125_140,
    additionalRate: 0.45,
    personalAllowanceTaperStart: 100_000,
  },
};

// ---------------------------------------------------------------------------
// UK — Scotland Income Tax
// No 2027/28 entry: the Scottish rate resolution for 2027/28 is not published, so a Scottish
// estimate for that year is refused rather than carried forward.
// Scotland sets its own income tax rates on non-savings, non-dividend income.
// NI contributions remain UK-wide (same as EWNI).
// ---------------------------------------------------------------------------

export interface UKScotlandIncomeTaxBand {
  /** Band name */
  name: string;
  /** Annual income at which this band begins (cumulative from £0) */
  from: number;
  /** Annual income at which this band ends (exclusive) — null = no limit */
  to: number | null;
  /** Marginal tax rate */
  rate: number;
}

export interface UKScotlandIncomeTaxYear {
  description: string;
  /**
   * Scottish personal allowance matches the UK-wide personal allowance.
   * The income threshold for the Scottish starter rate begins at £0 of taxable income
   * (after personal allowance deduction), so 'from' values below are cumulative
   * taxable income, not gross income.
   */
  personalAllowance: number;
  personalAllowanceTaperStart: number;
  bands: Array<UKScotlandIncomeTaxBand>;
}

export const UK_SCOTLAND_INCOME_TAX: Record<string, UKScotlandIncomeTaxYear> = {
  "2020/21": {
    description: "Scotland, 2020/21",
    personalAllowance: 12_500,
    personalAllowanceTaperStart: 100_000,
    bands: [
      { name: "Starter", from: 0, to: 2085, rate: 0.19 },
      { name: "Basic", from: 2085, to: 12_658, rate: 0.2 },
      { name: "Intermediate", from: 12_658, to: 30_930, rate: 0.21 },
      { name: "Higher", from: 30_930, to: 150_000, rate: 0.41 },
      { name: "Top", from: 150_000, to: null, rate: 0.46 },
    ],
  },
  "2021/22": {
    description: "Scotland, 2021/22",
    personalAllowance: 12_570,
    personalAllowanceTaperStart: 100_000,
    bands: [
      { name: "Starter", from: 0, to: 2097, rate: 0.19 },
      { name: "Basic", from: 2097, to: 12_726, rate: 0.2 },
      { name: "Intermediate", from: 12_726, to: 31_092, rate: 0.21 },
      { name: "Higher", from: 31_092, to: 150_000, rate: 0.41 },
      { name: "Top", from: 150_000, to: null, rate: 0.46 },
    ],
  },
  "2022/23": {
    description: "Scotland, 2022/23",
    personalAllowance: 12_570,
    personalAllowanceTaperStart: 100_000,
    bands: [
      { name: "Starter", from: 0, to: 2162, rate: 0.19 },
      { name: "Basic", from: 2162, to: 13_118, rate: 0.2 },
      { name: "Intermediate", from: 13_118, to: 31_092, rate: 0.21 },
      { name: "Higher", from: 31_092, to: 150_000, rate: 0.41 },
      { name: "Top", from: 150_000, to: null, rate: 0.46 },
    ],
  },
  "2023/24": {
    description: "Scotland, 2023/24",
    personalAllowance: 12_570,
    personalAllowanceTaperStart: 100_000,
    bands: [
      { name: "Starter", from: 0, to: 2162, rate: 0.19 },
      { name: "Basic", from: 2162, to: 13_118, rate: 0.2 },
      { name: "Intermediate", from: 13_118, to: 31_092, rate: 0.21 },
      { name: "Higher", from: 31_092, to: 125_140, rate: 0.42 },
      { name: "Top", from: 125_140, to: null, rate: 0.47 },
    ],
  },
  "2024/25": {
    description: "Scotland, 2024/25",
    personalAllowance: 12_570,
    personalAllowanceTaperStart: 100_000,
    bands: [
      { name: "Starter", from: 0, to: 2306, rate: 0.19 },
      { name: "Basic", from: 2306, to: 13_991, rate: 0.2 },
      { name: "Intermediate", from: 13_991, to: 31_092, rate: 0.21 },
      { name: "Higher", from: 31_092, to: 62_430, rate: 0.42 },
      { name: "Advanced", from: 62_430, to: 125_140, rate: 0.45 },
      { name: "Top", from: 125_140, to: null, rate: 0.48 },
    ],
  },
  "2025/26": {
    description: "Scotland, 2025/26",
    personalAllowance: 12_570,
    personalAllowanceTaperStart: 100_000,
    bands: [
      { name: "Starter", from: 0, to: 2827, rate: 0.19 },
      { name: "Basic", from: 2827, to: 14_921, rate: 0.2 },
      { name: "Intermediate", from: 14_921, to: 31_092, rate: 0.21 },
      { name: "Higher", from: 31_092, to: 62_430, rate: 0.42 },
      { name: "Advanced", from: 62_430, to: 125_140, rate: 0.45 },
      { name: "Top", from: 125_140, to: null, rate: 0.48 },
    ],
  },
  "2026/27": {
    description: "Scotland, 2026/27",
    personalAllowance: 12_570,
    personalAllowanceTaperStart: 100_000,
    bands: [
      { name: "Starter", from: 0, to: 3967, rate: 0.19 },
      { name: "Basic", from: 3967, to: 16_956, rate: 0.2 },
      { name: "Intermediate", from: 16_956, to: 31_092, rate: 0.21 },
      { name: "Higher", from: 31_092, to: 62_430, rate: 0.42 },
      { name: "Advanced", from: 62_430, to: 125_140, rate: 0.45 },
      { name: "Top", from: 125_140, to: null, rate: 0.48 },
    ],
  },
};

// ---------------------------------------------------------------------------
// UK — National Insurance Contributions
// NI is set UK-wide — applies to both EWNI and Scotland.
// ---------------------------------------------------------------------------

export interface UKEmployerNIRate {
  /** Earnings threshold above which employer pays secondary NI */
  secondaryThreshold: number;
  /** Secondary Class 1 NI rate */
  rate: number;
}

/**
 * UK Employer (Secondary Class 1) National Insurance rates & thresholds.
 * In the Autumn Budget 2024, the secondary threshold was reduced to £5,000/yr
 * and the rate increased from 13.8% to 15.0% starting April 2025 (2025/26 tax year).
 */
export const UK_EMPLOYER_NI_RATES: Record<string, UKEmployerNIRate> = {
  "2020/21": { secondaryThreshold: 8788, rate: 0.138 },
  "2021/22": { secondaryThreshold: 8840, rate: 0.138 },
  "2022/23": { secondaryThreshold: 9100, rate: 0.1453 }, // blended 15.05% / 13.8%
  "2023/24": { secondaryThreshold: 9100, rate: 0.138 },
  "2024/25": { secondaryThreshold: 9100, rate: 0.138 },
  "2025/26": { secondaryThreshold: 5000, rate: 0.15 },
  "2026/27": { secondaryThreshold: 5000, rate: 0.15 },
  // Announced: Budget 2026 OOTLAR Annex A keeps 15% and the secondary threshold (96 a week).
  "2027/28": { secondaryThreshold: 5000, rate: 0.15 },
};

export interface UKNationalInsuranceYear {
  description: string;
  /** Class 1 Primary (employees) */
  class1: {
    /** Lower Earnings Limit — no NI below this */
    lowerEarningsLimit: number;
    /** Primary Threshold — NI starts being charged here */
    primaryThreshold: number;
    /** Upper Earnings Limit — higher rate NI above this */
    upperEarningsLimit: number;
    /** Main rate (between primary threshold and UEL) */
    mainRate: number;
    /** Upper rate (above UEL) */
    upperRate: number;
  };
  /** Class 4 (self-employed on profits) */
  class4: {
    /** Lower Profits Limit */
    lowerProfitsLimit: number;
    /** Upper Profits Limit */
    upperProfitsLimit: number;
    /** Main rate (between lower and upper profits limits) */
    mainRate: number;
    /** Upper rate (above upper profits limit) */
    upperRate: number;
  };
  /** Class 2 (self-employed flat rate per week) — abolished from 2024/25 */
  class2: {
    abolished: boolean;
    weeklyRate: number;
    smallProfitsThreshold: number;
  };
}

export const UK_NATIONAL_INSURANCE: Record<string, UKNationalInsuranceYear> = {
  "2020/21": {
    description: "UK National Insurance, 2020/21",
    class1: {
      lowerEarningsLimit: 6240,
      primaryThreshold: 9500,
      upperEarningsLimit: 50_000,
      mainRate: 0.12,
      upperRate: 0.02,
    },
    class4: {
      lowerProfitsLimit: 9500,
      upperProfitsLimit: 50_000,
      mainRate: 0.09,
      upperRate: 0.02,
    },
    class2: { abolished: false, weeklyRate: 3.05, smallProfitsThreshold: 6475 },
  },
  "2021/22": {
    description: "UK National Insurance, 2021/22",
    class1: {
      lowerEarningsLimit: 6240,
      primaryThreshold: 9568,
      upperEarningsLimit: 50_270,
      mainRate: 0.12,
      upperRate: 0.02,
    },
    class4: {
      lowerProfitsLimit: 9568,
      upperProfitsLimit: 50_270,
      mainRate: 0.09,
      upperRate: 0.02,
    },
    class2: { abolished: false, weeklyRate: 3.05, smallProfitsThreshold: 6515 },
  },
  "2022/23": {
    description: "UK National Insurance, 2022/23 (rates changed mid-year)",
    class1: {
      lowerEarningsLimit: 6396,
      // APPROXIMATION of mid-year changes (annual method). Per-period figures: PT 9,880 to 5 Jul 2022 then
      // 12,570; main rate 13.25% to 5 Nov 2022 then 12%; additional rate 3.25% then 2%. We use the whole-year
      // annual-method figures GOV.UK prints for directors: PT 11,908, 12.73% / 2.73% (7 months at the higher
      // rate, 5 at the lower: (7*13.25 + 5*12)/12 = 12.73). 11,908 is HMRC's own annual figure, not a
      // time-weighted average. Source: https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2022-to-2023
      primaryThreshold: 11_908,
      upperEarningsLimit: 50_270,
      mainRate: 0.1273,
      upperRate: 0.0273,
    },
    class4: {
      lowerProfitsLimit: 11_908, // raised mid-year (annualised average threshold)
      upperProfitsLimit: 50_270,
      mainRate: 0.0973,
      upperRate: 0.0273,
    },
    class2: { abolished: false, weeklyRate: 3.15, smallProfitsThreshold: 6725 },
  },
  "2023/24": {
    description: "UK National Insurance, 2023/24",
    class1: {
      lowerEarningsLimit: 6396,
      primaryThreshold: 12_570,
      upperEarningsLimit: 50_270,
      // APPROXIMATION: 12% from 6 Apr 2023 to 5 Jan 2024, 10% from 6 Jan 2024 (8% only starts 6 Apr 2024).
      // 11.5% IS printed on the GOV.UK 2023 to 2024 employer page, as the directors' rate for the whole year
      // (annual method). Applying it to ordinary employees (who are on 12% then 10% by period) is an
      // approximation; it equals the evenly paid blend (9*12 + 3*10)/12.
      // Source: https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2023-to-2024
      mainRate: 0.115,
      upperRate: 0.02,
    },
    class4: {
      lowerProfitsLimit: 12_570,
      upperProfitsLimit: 50_270,
      mainRate: 0.09,
      upperRate: 0.02,
    },
    // Small profits threshold 6,725 (rates-and-allowances-national-insurance-contributions page). Class 2 is unused by any calculation.
    class2: { abolished: false, weeklyRate: 3.45, smallProfitsThreshold: 6725 },
  },
  "2024/25": {
    description: "UK National Insurance, 2024/25",
    class1: {
      lowerEarningsLimit: 6396,
      primaryThreshold: 12_570,
      upperEarningsLimit: 50_270,
      mainRate: 0.08,
      upperRate: 0.02,
    },
    class4: {
      lowerProfitsLimit: 12_570,
      upperProfitsLimit: 50_270,
      mainRate: 0.06,
      upperRate: 0.02,
    },
    class2: { abolished: true, weeklyRate: 0, smallProfitsThreshold: 0 },
  },
  "2025/26": {
    description: "UK National Insurance, 2025/26",
    class1: {
      // 6,500 (125 a week): https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2025-to-2026
      lowerEarningsLimit: 6500,
      primaryThreshold: 12_570,
      upperEarningsLimit: 50_270,
      mainRate: 0.08,
      upperRate: 0.02,
    },
    class4: {
      lowerProfitsLimit: 12_570,
      upperProfitsLimit: 50_270,
      mainRate: 0.06,
      upperRate: 0.02,
    },
    class2: { abolished: true, weeklyRate: 0, smallProfitsThreshold: 0 },
  },
  "2026/27": {
    description: "UK National Insurance, 2026/27",
    class1: {
      lowerEarningsLimit: 6708,
      primaryThreshold: 12_570,
      upperEarningsLimit: 50_270,
      mainRate: 0.08,
      upperRate: 0.02,
    },
    class4: {
      lowerProfitsLimit: 12_570,
      upperProfitsLimit: 50_270,
      mainRate: 0.06,
      upperRate: 0.02,
    },
    class2: { abolished: true, weeklyRate: 0, smallProfitsThreshold: 0 },
  },
  // Announced: Budget 2026 OOTLAR Annex A. LEL 133 a week (133 x 52 = 6,916); PT 242 and UEL 967
  // a week stay at the frozen annual 12,570 and 50,270; Class 4 limits unchanged. The 2027/28
  // contribution regulations were not found when this was added (19 November 2026).
  "2027/28": {
    description: "UK National Insurance, 2027/28",
    class1: {
      lowerEarningsLimit: 6916,
      primaryThreshold: 12_570,
      upperEarningsLimit: 50_270,
      mainRate: 0.08,
      upperRate: 0.02,
    },
    class4: {
      lowerProfitsLimit: 12_570,
      upperProfitsLimit: 50_270,
      mainRate: 0.06,
      upperRate: 0.02,
    },
    class2: { abolished: true, weeklyRate: 0, smallProfitsThreshold: 0 },
  },
};

// ---------------------------------------------------------------------------
// UK — Student Loan Repayment Plans
// ---------------------------------------------------------------------------

export interface UKStudentLoanPlan {
  name: string;
  /** Annual repayment threshold */
  threshold: number;
  /** Repayment rate on income above threshold */
  rate: number;
  /**
   * True where the plan exists but no repayment is collected in the year (Plan 5 before 2026/27,
   * SI 2009/470 reg 15(2BA)). The repayment is 0 and the threshold is not a real band edge.
   */
  noRepaymentDue?: true;
}

export interface UKStudentLoanYear {
  description: string;
  plans: {
    /** Absent where the year's threshold is not published (2027/28 so far). */
    plan1?: UKStudentLoanPlan;
    plan2: UKStudentLoanPlan;
    /** Scotland. Absent where the year's source page lists no Plan 4 threshold. */
    plan4?: UKStudentLoanPlan;
    /**
     * Absent before Plan 5 existed. Listed from 2023/24 (loans for courses from 1 August 2023) with
     * `noRepaymentDue` until 2026/27: SI 2009/470 reg 15(2BA) collects nothing on or before
     * 5 April 2026 (https://www.legislation.gov.uk/uksi/2009/470/regulation/15).
     */
    plan5?: UKStudentLoanPlan;
    postgrad: UKStudentLoanPlan;
  };
}

/**
 * Statutory write-off periods in years, by plan. Not tax-year dependent, so kept
 * apart from UK_STUDENT_LOANS. Simplified: the age-65 rules for older Plan 1 and
 * Plan 4 loans are not modelled.
 * Source: https://www.gov.uk/repaying-your-student-loan/when-your-student-loan-gets-written-off-or-cancelled
 * (current rules; per-tax-year variation not checked, so the dates by year are UNVERIFIED).
 */
export const STUDENT_LOAN_WRITE_OFF_YEARS = {
  plan1: 25,
  plan2: 30,
  plan4: 30,
  plan5: 40,
  postgrad: 30,
} as const satisfies Record<keyof UKStudentLoanYear["plans"], number>;

/**
 * Student loan interest, percent a year, by plan. Set each September for the academic year, so kept
 * apart from the tax-year tables. An estimate over the life of a loan holds today's rate and says
 * so. TODO 1 September 2027: replace every figure and both dates, here and in the words
 * (`studentLoanAssumptions` in @flump/copy), from the August 2027 announcement.
 * Plan 2 rises with pay in a straight line from RPI to RPI plus 3 points, then stops at the cap,
 * which the regulations set for this one year.
 * Sources, read 22 December 2026:
 * https://www.gov.uk/repaying-your-student-loan/what-you-pay
 * https://www.gov.uk/guidance/how-interest-is-calculated-plan-2 (at 40,000: 5.46%)
 * https://www.gov.uk/government/news/student-loans-interest-rates-and-repayment-threshold-announcement--7
 * https://www.legislation.gov.uk/uksi/2026/743 (the 6% cap)
 */
export const STUDENT_LOAN_INTEREST = {
  validFrom: "2026-09-01",
  validTo: "2027-08-31",
  percent: { plan1: 4.1, plan4: 4.1, plan5: 4.1, postgrad: 6 },
  plan2: { base: 4.1, rise: 3, cap: 6, lowerIncome: 29_385, upperIncome: 52_885 },
} as const;

/** This year's interest on a plan, percent a year, at this salary. */
export function studentLoanInterestPercent(
  plan: keyof UKStudentLoanYear["plans"],
  annualSalary: number,
): number {
  if (plan !== "plan2") {
    return STUDENT_LOAN_INTEREST.percent[plan];
  }
  const { base, rise, cap, lowerIncome, upperIncome } = STUDENT_LOAN_INTEREST.plan2;
  const share = (annualSalary - lowerIncome) / (upperIncome - lowerIncome);
  return Math.min(cap, base + rise * Math.min(1, Math.max(0, share)));
}

export const UK_STUDENT_LOANS: Record<string, UKStudentLoanYear> = {
  // 2020/21 to 2022/23 added in E4 T2. Source for each year: the "Student loan and
  // postgraduate loan recovery" table on
  // https://www.gov.uk/guidance/rates-and-thresholds-for-employers-YYYY-to-YYYY
  // (2020 to 2021, 2021 to 2022, 2022 to 2023). Plan 5 did not exist yet.
  // UNVERIFIED: 2020/21 Plan 4 is not listed on the 2020 to 2021 page, so it is omitted, not guessed.
  "2020/21": {
    description: "Student loans, 2020/21",
    plans: {
      plan1: { name: "Plan 1", threshold: 19_390, rate: 0.09 },
      plan2: { name: "Plan 2", threshold: 26_575, rate: 0.09 },
      postgrad: { name: "Postgrad", threshold: 21_000, rate: 0.06 },
    },
  },
  "2021/22": {
    description: "Student loans, 2021/22",
    plans: {
      plan1: { name: "Plan 1", threshold: 19_895, rate: 0.09 },
      plan2: { name: "Plan 2", threshold: 27_295, rate: 0.09 },
      plan4: { name: "Plan 4 (Scotland)", threshold: 25_000, rate: 0.09 },
      postgrad: { name: "Postgrad", threshold: 21_000, rate: 0.06 },
    },
  },
  "2022/23": {
    description: "Student loans, 2022/23",
    plans: {
      plan1: { name: "Plan 1", threshold: 20_195, rate: 0.09 },
      plan2: { name: "Plan 2", threshold: 27_295, rate: 0.09 },
      plan4: { name: "Plan 4 (Scotland)", threshold: 25_375, rate: 0.09 },
      postgrad: { name: "Postgrad", threshold: 21_000, rate: 0.06 },
    },
  },
  "2023/24": {
    description: "Student loans, 2023/24",
    plans: {
      plan1: { name: "Plan 1", threshold: 22_015, rate: 0.09 },
      plan2: { name: "Plan 2", threshold: 27_295, rate: 0.09 },
      plan4: { name: "Plan 4 (Scotland)", threshold: 27_660, rate: 0.09 },
      plan5: { name: "Plan 5", threshold: 25_000, rate: 0.09, noRepaymentDue: true },
      postgrad: { name: "Postgrad", threshold: 21_000, rate: 0.06 },
    },
  },
  "2024/25": {
    description: "Student loans, 2024/25",
    plans: {
      plan1: { name: "Plan 1", threshold: 24_990, rate: 0.09 },
      plan2: { name: "Plan 2", threshold: 27_295, rate: 0.09 },
      plan4: { name: "Plan 4 (Scotland)", threshold: 31_395, rate: 0.09 },
      plan5: { name: "Plan 5", threshold: 25_000, rate: 0.09, noRepaymentDue: true },
      postgrad: { name: "Postgrad", threshold: 21_000, rate: 0.06 },
    },
  },
  // E4 T3a: 2025/26 Plan 1/2/4 corrected (this key previously held the 2026/27 figures).
  // Source: https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2025-to-2026
  // Plan 5: nothing is collected before 6 April 2026 (SI 2009/470 reg 15(2BA)), so the 2025 to 2026
  // page lists no Plan 5 threshold; 25,000 is the 2026/27 figure, kept only as the plan's terms.
  "2025/26": {
    description: "Student loans, 2025/26",
    plans: {
      plan1: { name: "Plan 1", threshold: 26_065, rate: 0.09 },
      plan2: { name: "Plan 2", threshold: 28_470, rate: 0.09 },
      plan4: { name: "Plan 4 (Scotland)", threshold: 32_745, rate: 0.09 },
      plan5: { name: "Plan 5", threshold: 25_000, rate: 0.09, noRepaymentDue: true },
      postgrad: { name: "Postgrad", threshold: 21_000, rate: 0.06 },
    },
  },
  "2026/27": {
    description: "Student loans, 2026/27",
    plans: {
      plan1: { name: "Plan 1", threshold: 26_900, rate: 0.09 },
      plan2: { name: "Plan 2", threshold: 29_385, rate: 0.09 },
      plan4: { name: "Plan 4 (Scotland)", threshold: 33_795, rate: 0.09 },
      plan5: { name: "Plan 5", threshold: 25_000, rate: 0.09 },
      postgrad: { name: "Postgrad", threshold: 21_000, rate: 0.06 },
    },
  },
  // Announced: DfE and Welsh Government, 12 November 2026
  // (https://www.gov.uk/government/news/student-loans-repayment-threshold-announcement):
  // Plan 2 stays 29,385, Plan 5 rises to 26,025, Plan 3 (postgraduate) stays 21,000.
  // Plan 1 and Plan 4 thresholds for 2027/28 are not published, so they are omitted, not guessed.
  "2027/28": {
    description: "Student loans, 2027/28",
    plans: {
      plan2: { name: "Plan 2", threshold: 29_385, rate: 0.09 },
      plan5: { name: "Plan 5", threshold: 26_025, rate: 0.09 },
      postgrad: { name: "Postgrad", threshold: 21_000, rate: 0.06 },
    },
  },
};

// ---------------------------------------------------------------------------
// UK — Child Benefit weekly rates and HICBC parameters (E25-T3)
// ---------------------------------------------------------------------------

export interface UKChildBenefitYear {
  /** Weekly rate for the eldest or only child ("enhanced rate"), GBP. */
  eldestWeekly: number;
  /** Weekly rate for each other child ("other cases"), GBP. */
  otherWeekly: number;
  // One weekly rate per tax year: it applies to every week whose Monday falls in the year. The
  // week count (52 or 53) is worked from the calendar by `childBenefitWeeksInTaxYear` (uk-hicbc.ts).
  /** Adjusted net income above which the High Income Child Benefit Charge starts. */
  hicbcThresholdStart: number;
  /** The charge is 1% of Child Benefit per full step of adjusted net income over the start. */
  hicbcStepWidth: number;
}

/**
 * Child Benefit weekly rates per tax year and the High Income Child Benefit Charge
 * thresholds (GOV.UK child-benefit-tax-charge: over 50,000 at 1% per 100 up to 2023/24,
 * over 60,000 at 1% per 200 from 2024/25). Weekly rates for 2020/21 to 2026/27 were read in each
 * year's uprating instrument by fable-decider on 2026-11-25 (see `docs/tax-sources/hicbc-child-benefit.md`
 * and the `childBenefit` registry key).
 */
export const UK_CHILD_BENEFIT: Record<string, UKChildBenefitYear> = {
  "2020/21": {
    eldestWeekly: 21.05,
    otherWeekly: 13.95,
    hicbcThresholdStart: 50_000,
    hicbcStepWidth: 100,
  },
  "2021/22": {
    eldestWeekly: 21.15,
    otherWeekly: 14.0,
    hicbcThresholdStart: 50_000,
    hicbcStepWidth: 100,
  },
  "2022/23": {
    eldestWeekly: 21.8,
    otherWeekly: 14.45,
    hicbcThresholdStart: 50_000,
    hicbcStepWidth: 100,
  },
  "2023/24": {
    eldestWeekly: 24.0,
    otherWeekly: 15.9,
    hicbcThresholdStart: 50_000,
    hicbcStepWidth: 100,
  },
  "2024/25": {
    eldestWeekly: 25.6,
    otherWeekly: 16.95,
    hicbcThresholdStart: 60_000,
    hicbcStepWidth: 200,
  },
  "2025/26": {
    eldestWeekly: 26.05,
    otherWeekly: 17.25,
    hicbcThresholdStart: 60_000,
    hicbcStepWidth: 200,
  },
  "2026/27": {
    eldestWeekly: 27.05,
    otherWeekly: 17.9,
    hicbcThresholdStart: 60_000,
    hicbcStepWidth: 200,
  },
  // Weekly rates announced: Budget 2026 OOTLAR Annex A (28.00 / 18.55). HICBC start and step are
  // fixed amounts on the GOV.UK child-benefit-tax-charge page (from 2024 to 2025 onwards).
  "2027/28": {
    eldestWeekly: 28,
    otherWeekly: 18.55,
    hicbcThresholdStart: 60_000,
    hicbcStepWidth: 200,
  },
};

// ---------------------------------------------------------------------------
// Helper utilities
// ---------------------------------------------------------------------------

/**
 * Returns the tax year whose RATES apply today, e.g. "2025/26". Never throws once the clock
 * passes the last supported year: it then returns the latest supported year (see
 * getUkTaxYearContext, which also says it is a fallback so the UI can show a banner).
 * @deprecated Use getUkTaxYearContext() so `isFallback` is not lost.
 */
export function getCurrentUKTaxYear(): string {
  return getUkTaxYearContext().ratesYear;
}

/** Returns all supported UK tax year keys in chronological order. */
export function getAvailableUKTaxYears(): Array<string> {
  // The supported list, not the table keys: provisional years (2027/28) have rows but are not
  // supported yet.
  return [...SUPPORTED_UK_TAX_YEARS];
}
