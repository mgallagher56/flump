/**
 * Canonical UK tax-year API (E4 T2).
 *
 * One year-keyed rules object per supported tax year (2020/21 to 2026/27) and
 * pure calculators that take it. The raw tables stay in tax-rules.ts; this
 * module adds the per-year dividend and savings tables (moved out of
 * tax-calculator.ts) and the year resolver.
 *
 * Policy: figures are only the ones verified against GOV.UK pages. Anything
 * that could not be verified keeps the value the engine already used and is
 * listed in `UkTaxYearRules.unverified` as "UNVERIFIED: <reason>". Nothing
 * here is signed off until the owner signs off the test vectors.
 *
 * Money is pounds as floats. `roundPence` is applied at public result
 * boundaries only; there is no whole-pound rounding inside the calculators.
 *
 * The date and year helpers live in uk-tax-year-calendar.ts and are re-exported
 * here, so tax-rules.ts can use them without importing this module.
 */

import {
  UK_CHILD_BENEFIT,
  UK_EMPLOYER_NI_RATES,
  UK_EWNI_INCOME_TAX,
  UK_NATIONAL_INSURANCE,
  UK_SCOTLAND_INCOME_TAX,
  UK_STUDENT_LOANS,
} from "./tax-rules.js";
import type {
  UKChildBenefitYear,
  UKEmployerNIRate,
  UKEWNIIncomeTaxYear,
  UKNationalInsuranceYear,
  UKScotlandIncomeTaxYear,
  UKStudentLoanYear,
} from "./tax-rules.js";
import { PROVISIONAL_UK_TAX_YEARS, SUPPORTED_UK_TAX_YEARS } from "./types.js";
import type { UkRatesYear, UkTaxRegion, UkTaxYear } from "./types.js";
import {
  ruleAnnouncedNotes,
  ruleSourcesFor,
  ruleSourceUrls,
  ruleUnverifiedNotes,
  UK_STATE_PENSION_SOURCES,
} from "./uk-rule-sources.js";
import type { UkRuleSources, UkStatePensionYear } from "./uk-rule-sources.js";
import {
  compareTaxYearLabels,
  getFirstUnsupportedUkTaxYear,
  getLatestSupportedUkTaxYear,
  getUkTaxYearContext,
  isProvisionalUkTaxYear,
  isSupportedUkTaxYear,
  isUkRatesYear,
  UnsupportedUkTaxYearError,
} from "./uk-tax-year-calendar.js";

export {
  getCurrentUkTaxYear,
  getFirstUnsupportedUkTaxYear,
  getLatestSupportedUkTaxYear,
  getUkCalendarDate,
  getUkClockHour,
  getUkTaxYearContext,
  getUkTaxYearForDate,
  isProvisionalUkTaxYear,
  isSupportedUkTaxYear,
  ratesContextForYear,
  taxYearToParam,
  type UkTaxYearContext,
  UnsupportedUkTaxYearError,
} from "./uk-tax-year-calendar.js";
export { PROVISIONAL_UK_TAX_YEARS, SUPPORTED_UK_TAX_YEARS };

// ---------------------------------------------------------------------------
// Money helpers (D5-a)
// ---------------------------------------------------------------------------

/** Rounds to the nearest penny. Apply only at public result boundaries. */
export function roundPence(x: number): number {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

/**
 * Contributions, with the top-up, that get relief when UK earnings are lower than this (FA 2004
 * s.190(3)). Here and not with the other pension facts, so the tax estimate reads it alone.
 */
export const PENSION_RELIEF_BASIC_AMOUNT_GBP = 3600;

/**
 * Basic-rate relief added at source: a net pension payment grossed up by 1 / (1 - basic rate),
 * x 1.25 at 20%. The same factor turns a gross relief at source percentage back into the net paid.
 */
export function reliefAtSourceGrossUp(rules: Pick<UkTaxYearRules, "ewni">): number {
  return 1 / (1 - rules.ewni.basicRate);
}

/**
 * The year's Income Tax rates as percentages, lowest first: Scotland's bands, or the basic, higher
 * and additional rates of the rest of the UK. A year with no Scottish rates gives the latter.
 */
export function incomeTaxRatesPct(
  rules: Pick<UkTaxYearRules, "ewni" | "scotland">,
  scottish: boolean,
): Array<number> {
  const { basicRate, higherRate, additionalRate } = rules.ewni;
  const rates =
    scottish && rules.scotland
      ? rules.scotland.bands.map((band) => band.rate)
      : [basicRate, higherRate, additionalRate];
  return rates.map((rate) => Math.round(rate * 1000) / 10);
}

/** Parses a money value once. null, undefined, blank and non-numeric input give 0. */
export function toMoney(value: number | string | null | undefined): number {
  if (value === null || value === undefined) {
    return 0;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return 0;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : 0;
}

// ---------------------------------------------------------------------------
// Year resolution (D8-a: year starts on 6 April, string based)
// ---------------------------------------------------------------------------

export type UkTaxYearClassification =
  | { kind: "supported" }
  | { kind: "fallback"; ratesYear: UkTaxYear }
  | { kind: "unsupported"; reason: "before-earliest" | "too-far-ahead" | "malformed" };

/**
 * How an explicit year (a record, a selector, an MCP argument) will be treated.
 * Only the year straight after the latest supported one may use the latest rates (with a
 * visible banner); everything else unsupported must be rejected, never substituted.
 */
export function classifyUkTaxYear(year: string): UkTaxYearClassification {
  if (isSupportedUkTaxYear(year)) {
    return { kind: "supported" };
  }
  const m = /^(\d{4})\/(\d{2})$/.exec(year);
  if (!m || (Number(m[1]) + 1) % 100 !== Number(m[2])) {
    return { kind: "unsupported", reason: "malformed" };
  }
  if (year === getFirstUnsupportedUkTaxYear()) {
    return { kind: "fallback", ratesYear: getLatestSupportedUkTaxYear() };
  }
  return compareTaxYearLabels(year, getLatestSupportedUkTaxYear()) > 0
    ? { kind: "unsupported", reason: "too-far-ahead" }
    : { kind: "unsupported", reason: "before-earliest" };
}

/** Human label, e.g. "2026/27" -> "6 April 2026 to 5 April 2027". */
export function formatTaxYearLabel(year: string, long = false): string {
  if (!long) {
    return year;
  }
  const start = Number.parseInt(year.slice(0, 4), 10);
  return `6 April ${start} to 5 April ${start + 1}`;
}

/**
 * Strict resolver used by every calculator.
 * - undefined: the current year per getUkTaxYearContext (falls back to the latest supported
 *   year after it, never throws once past the last year).
 * - a supported year: itself.
 * - anything else: throws UnsupportedUkTaxYearError. No calculator substitutes a year on its own.
 */
export function resolveUkTaxYear(year?: string, now?: Date): UkTaxYear {
  if (year === undefined) {
    return getUkTaxYearContext(now).ratesYear;
  }
  if (!isSupportedUkTaxYear(year)) {
    throw new UnsupportedUkTaxYearError(year);
  }
  return year;
}

// ---------------------------------------------------------------------------
// Per-year tables added by this module
// ---------------------------------------------------------------------------

export interface UkSavingsRules {
  /** Personal savings allowance, basic-rate taxpayer. */
  psaBasic: number;
  psaHigher: number;
  psaAdditional: number;
  /**
   * Starting rate for savings band (0%), reduced 1 for 1 by non-savings income above the
   * personal allowance.
   */
  startingRateBand: number;
}

export interface UkDividendRules {
  allowance: number;
  basicRate: number;
  higherRate: number;
  additionalRate: number;
}

// PSA 1,000 / 500 / 0: https://www.gov.uk/apply-tax-free-interest-on-savings/how-much-is-tax-free
// (current guidance, no tax year named, so only treated as verified for 2026/27).
// Carried over unchanged from tax-calculator.ts and uk-tax.ts for every year.
// Starting rate for savings 5,000 at 0%: same page ("starting rate for savings"), unchanged
// since 2015/16 and carried for every supported year.
const SAVINGS: UkSavingsRules = {
  psaBasic: 1000,
  psaHigher: 500,
  psaAdditional: 0,
  startingRateBand: 5000,
};

// Dividends: https://www.gov.uk/tax-on-dividends and
// https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past
// 2023/24 to 2026/27 are verified. 2026/27 ordinary and upper rates rose to
// 10.75% and 35.75% from 6 April 2026 (additional stays 39.35%, allowance 500).
// 2020/21 to 2022/23 come from the point-in-time versions of ITA 2007 on
// legislation.gov.uk, read for this change: s.8 rates and s.13A allowance (2,000, all three years).
// 2020/21 and 2021/22 (s.8 at 06/04/2020 and 06/04/2021): 7.5% / 32.5% / 38.1%
//   https://www.legislation.gov.uk/ukpga/2007/3/section/8/2021-04-06
// 2022/23 (s.8 at 06/04/2022): 8.75% / 33.75% / 39.35%
//   https://www.legislation.gov.uk/ukpga/2007/3/section/8/2022-04-06
//   https://www.legislation.gov.uk/ukpga/2007/3/section/13A/2022-04-06
const DIVIDENDS_2020_TO_2022: UkDividendRules = {
  allowance: 2000,
  basicRate: 0.075,
  higherRate: 0.325,
  additionalRate: 0.381,
};
const DIVIDENDS_2022_23: UkDividendRules = {
  allowance: 2000,
  basicRate: 0.0875,
  higherRate: 0.3375,
  additionalRate: 0.3935,
};

const DIVIDENDS: Record<UkRatesYear, UkDividendRules> = {
  "2020/21": DIVIDENDS_2020_TO_2022,
  "2021/22": DIVIDENDS_2020_TO_2022,
  "2022/23": DIVIDENDS_2022_23,
  "2023/24": { allowance: 1000, basicRate: 0.0875, higherRate: 0.3375, additionalRate: 0.3935 },
  "2024/25": { allowance: 500, basicRate: 0.0875, higherRate: 0.3375, additionalRate: 0.3935 },
  "2025/26": { allowance: 500, basicRate: 0.0875, higherRate: 0.3375, additionalRate: 0.3935 },
  "2026/27": { allowance: 500, basicRate: 0.1075, higherRate: 0.3575, additionalRate: 0.3935 },
  // Enacted: FA 2026 s.4 (10.75% and 35.75% for 2026/27 and later years); allowance 500 (ITA s.13A),
  // additional 39.35% unchanged. Budget 2026 OOTLAR Annex A prints the same for 2027/28.
  "2027/28": { allowance: 500, basicRate: 0.1075, higherRate: 0.3575, additionalRate: 0.3935 },
};

/** Rates for one kind of income: basic, higher and additional. */
export interface UkIncomeRates {
  basicRate: number;
  higherRate: number;
  additionalRate: number;
}

const MAIN_RATES_20_40_45: UkIncomeRates = {
  basicRate: 0.2,
  higherRate: 0.4,
  additionalRate: 0.45,
};

// Owner choice (19 November 2026): "Announced 24/44/49".
// Announced: Budget 2026 OOTLAR 1.1 and 1.2 (Finance Bill 2026-27) set savings and property rates of
// 24/44/49 for 2027/28. Enacted today: Finance Act 2026 s.5 (savings) and s.7 (property), 22/42/47.
const ANNOUNCED_2027_28: UkIncomeRates = {
  basicRate: 0.24,
  higherRate: 0.44,
  additionalRate: 0.49,
};

// Savings rates. Up to 2026/27 they equal the main rates, 20/40/45 (the GOV.UK income tax rates
// table taxes savings above the starting rate at the basic, higher and additional rates).
const SAVINGS_RATES: Record<UkRatesYear, UkIncomeRates> = {
  "2020/21": MAIN_RATES_20_40_45,
  "2021/22": MAIN_RATES_20_40_45,
  "2022/23": MAIN_RATES_20_40_45,
  "2023/24": MAIN_RATES_20_40_45,
  "2024/25": MAIN_RATES_20_40_45,
  "2025/26": MAIN_RATES_20_40_45,
  "2026/27": MAIN_RATES_20_40_45,
  "2027/28": ANNOUNCED_2027_28,
};

// Property rates exist from 2027/28 (ITA 2007 s.6D and s.11CA, inserted by FA 2026 s.6). Before
// that, property income is non-savings income charged at the main rates, so there are none (null).
const PROPERTY_RATES: Record<UkRatesYear, UkIncomeRates | null> = {
  "2020/21": null,
  "2021/22": null,
  "2022/23": null,
  "2023/24": null,
  "2024/25": null,
  "2025/26": null,
  "2026/27": null,
  "2027/28": ANNOUNCED_2027_28,
};

/** Savings rates (above the starting rate and the savings allowance) for a supported or provisional year. */
export function getUkSavingsRates(year: string): UkIncomeRates {
  if (!isUkRatesYear(year)) {
    throw new UnsupportedUkTaxYearError(year, "savings rates");
  }
  return SAVINGS_RATES[year];
}

/**
 * Property rates for a supported or provisional year, or null before 2027/28, when property
 * income took the main rates.
 */
export function getUkPropertyRates(year: string): UkIncomeRates | null {
  if (!isUkRatesYear(year)) {
    throw new UnsupportedUkTaxYearError(year, "property rates");
  }
  return PROPERTY_RATES[year];
}

/** Dividend allowance and rates for a supported or provisional year. */
export function getUkDividendRules(year: string): UkDividendRules {
  if (!isUkRatesYear(year)) {
    throw new UnsupportedUkTaxYearError(year, "dividend");
  }
  return DIVIDENDS[year];
}

// Pension annual allowance (E25-T1). Verified for every supported year against HMRC's per-year
// table (https://www.gov.uk/government/publications/rates-and-allowances-pension-schemes/pension-schemes-rates):
// 40,000 for 2020/21 to 2022/23, 60,000 from 2023/24.
const PENSION_ANNUAL_ALLOWANCE: Record<UkRatesYear, number> = {
  "2020/21": 40_000,
  "2021/22": 40_000,
  "2022/23": 40_000,
  "2023/24": 60_000,
  "2024/25": 60_000,
  "2025/26": 60_000,
  "2026/27": 60_000,
  // Budget 2026 OOTLAR Annex A: 60,000 for 2027/28.
  "2027/28": 60_000,
};

// Pension lump sum allowance: the most that can be taken tax-free across all pensions, 268,275,
// from 6 April 2024, when it replaced the lifetime allowance
// (https://www.gov.uk/tax-on-your-private-pension/lump-sum-allowance). Years before 2024/25
// had the lifetime allowance instead, so they have no lump sum allowance (null).
const PENSION_LUMP_SUM_ALLOWANCE: Record<UkRatesYear, number | null> = {
  "2020/21": null,
  "2021/22": null,
  "2022/23": null,
  "2023/24": null,
  "2024/25": 268_275,
  "2025/26": 268_275,
  "2026/27": 268_275,
  // Budget 2026 OOTLAR Annex A: 268,275 for 2027/28.
  "2027/28": 268_275,
};

/**
 * Self Assessment figures that are the same in every supported year.
 * - Trading and property allowances, 1,000 each, from 2017 to 2018:
 *   https://www.gov.uk/guidance/tax-free-allowances-on-property-and-trading-income (read 2026-11-14).
 * - Payments on account: none when the last bill was less than 1,000, or when more than 80% of the
 *   tax owed was already taken at source:
 *   https://www.gov.uk/understand-self-assessment-bill/payments-on-account (read 2026-11-14).
 */
export interface UkSelfAssessmentRules {
  tradingAllowance: number;
  propertyAllowance: number;
  /** Payments on account are due when the bill is this much or more. */
  paymentsOnAccountThreshold: number;
  /** No payments on account when more than this share of the tax owed was taken at source. */
  paymentsOnAccountSourceShare: number;
}

const SELF_ASSESSMENT: UkSelfAssessmentRules = {
  tradingAllowance: 1000,
  propertyAllowance: 1000,
  paymentsOnAccountThreshold: 1000,
  paymentsOnAccountSourceShare: 0.8,
};

// ISA allowance 20,000: https://www.gov.uk/individual-savings-accounts ("In the 2026 to 2027 tax
// year, the maximum you can save in ISAs is 20,000"). Other years UNVERIFIED in the registry.
const ISA_ALLOWANCE = 20_000;

interface UkPensionAllowances {
  pensionAnnualAllowance: number;
  pensionLumpSumAllowance: number | null;
  isaAllowance: number;
}

/** Pension annual allowance, lump sum allowance and ISA allowance for a supported or provisional year. */
export function getUkPensionAllowances(year: string): UkPensionAllowances {
  if (!isUkRatesYear(year)) {
    throw new UnsupportedUkTaxYearError(year, "pension and ISA allowance");
  }
  return {
    pensionAnnualAllowance: PENSION_ANNUAL_ALLOWANCE[year],
    pensionLumpSumAllowance: PENSION_LUMP_SUM_ALLOWANCE[year],
    isaAllowance: ISA_ALLOWANCE,
  };
}

// State Pension. Weekly rates per tax year, from the GOV.UK benefit and pension rates publications
// (see UK_STATE_PENSION_SOURCES). 2020/21 to 2022/23 are UNVERIFIED in the registry. The annual
// figure is weekly x 52 (GOV.UK/owner: 241.30 -> 12,547.60, 250.70 -> 13,036.40).
export interface UkStatePensionRules {
  /** Full new State Pension, pounds per week. */
  fullNewWeekly: number;
  /** Full new State Pension, pounds per year (weekly x 52, to the penny). */
  fullNewAnnual: number;
  /** Old basic State Pension (category A or B), pounds per week. */
  basicWeekly: number;
  /** Qualifying years needed for the full new State Pension. */
  qualifyingYearsForFull: 35;
  /** Minimum qualifying years for any new State Pension (pro rata below 35). */
  minQualifyingYears: 10;
}

const STATE_PENSION_WEEKLY: Record<UkStatePensionYear, { fullNew: number; basic: number }> = {
  "2020/21": { fullNew: 175.2, basic: 134.25 },
  "2021/22": { fullNew: 179.6, basic: 137.6 },
  "2022/23": { fullNew: 185.15, basic: 141.85 },
  "2023/24": { fullNew: 203.85, basic: 156.2 },
  "2024/25": { fullNew: 221.2, basic: 169.5 },
  "2025/26": { fullNew: 230.25, basic: 176.45 },
  "2026/27": { fullNew: 241.3, basic: 184.9 },
  "2027/28": { fullNew: 250.7, basic: 192.1 },
};

/** State Pension age today: 67 (66 for people born 6 Apr 1960 to 5 Mar 1961 while it phases up). UNVERIFIED in the registry. */
export const UK_STATE_PENSION_AGE = 67;

export function isUkStatePensionYear(year: string): year is UkStatePensionYear {
  return Object.hasOwn(UK_STATE_PENSION_SOURCES, year);
}

/**
 * State Pension rates for a tax year, including the announced 2027/28 rate which is not yet a
 * supported tax year for the other calculators. Throws for any other year.
 */
export function getUkStatePensionRules(year: string): UkStatePensionRules {
  if (!isUkStatePensionYear(year)) {
    throw new UnsupportedUkTaxYearError(year, "State Pension");
  }
  const w = STATE_PENSION_WEEKLY[year];
  return {
    fullNewWeekly: w.fullNew,
    fullNewAnnual: roundPence(w.fullNew * 52),
    basicWeekly: w.basic,
    qualifyingYearsForFull: 35,
    minQualifyingYears: 10,
  };
}

/** Full new State Pension annual amount for a number of qualifying years: pro rata, 0 under 10, capped at 35. */
export function calculateNewStatePensionAnnual(qualifyingYears: number, year: string): number {
  const rules = getUkStatePensionRules(year);
  const years = Number.isFinite(qualifyingYears) ? Math.floor(Math.max(0, qualifyingYears)) : 0;
  if (years < rules.minQualifyingYears) {
    return 0;
  }
  return roundPence(
    rules.fullNewAnnual *
      (Math.min(years, rules.qualifyingYearsForFull) / rules.qualifyingYearsForFull),
  );
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export interface UkTaxYearRules {
  year: UkRatesYear;
  ewni: UKEWNIIncomeTaxYear;
  /**
   * Scottish rates and bands, or null for a provisional year whose Scottish rate resolution is
   * not published (2027/28). Read it through `requireScottishRules`, which refuses a null table.
   */
  scotland: UKScotlandIncomeTaxYear | null;
  ni: UKNationalInsuranceYear;
  employerNi: UKEmployerNIRate;
  studentLoans: UKStudentLoanYear;
  savings: UkSavingsRules;
  /** Rates on savings income above the starting rate and the allowance (the main rates before 2027/28). */
  savingsRates: UkIncomeRates;
  /** Rates on property income from 2027/28; null before, when property income took the main rates. */
  propertyRates: UkIncomeRates | null;
  dividends: UkDividendRules;
  /** Trading and property allowances and the payments on account thresholds. */
  selfAssessment: UkSelfAssessmentRules;
  /** Child Benefit weekly rates and High Income Child Benefit Charge thresholds (E25-T3). */
  hicbc: UKChildBenefitYear;
  giftAidGrossUp: 1.25;
  /** Unique source URLs, derived from `ruleSources`. */
  sources: Array<string>;
  /** Per-figure-group source URL and verification status (E25-T1). */
  ruleSources: UkRuleSources;
  /** Annual allowance for pensions (gross contributions, before tapering). */
  pensionAnnualAllowance: number;
  /**
   * Tax-free cash across all pensions (the lump sum allowance), or `null` before 2024/25, when
   * the lifetime allowance applied instead.
   */
  pensionLumpSumAllowance: number | null;
  /** ISA subscription allowance across all ISAs. */
  isaAllowance: number;
  /** State Pension rates for this tax year. */
  statePension: UkStatePensionRules;
  /**
   * Adjusted net income at which the personal allowance is fully lost:
   * taper start + 2 x personal allowance (GBP1 lost per GBP2).
   */
  taperEnd: number;
  /** True only when `unverified` and `announced` are both empty. */
  verified: boolean;
  /**
   * True for a year whose figures are partly announced, not yet law (2027/28). The UI says so
   * with the "provisional" rates notice.
   */
  provisional: boolean;
  /** One "ANNOUNCED, NOT YET LAW: <reason>" line per announced figure group (provisional years). */
  announced: Array<string>;
  /** One "UNVERIFIED: <reason>" line per figure not confirmed on GOV.UK. */
  unverified: Array<string>;
}

export function getUkTaxYearRules(year: UkRatesYear): UkTaxYearRules {
  if (!isUkRatesYear(year)) {
    throw new UnsupportedUkTaxYearError(String(year));
  }
  const ewni = UK_EWNI_INCOME_TAX[year];
  const scotland = UK_SCOTLAND_INCOME_TAX[year];
  const ni = UK_NATIONAL_INSURANCE[year];
  const employerNi = UK_EMPLOYER_NI_RATES[year];
  const studentLoans = UK_STUDENT_LOANS[year];
  const hicbc = UK_CHILD_BENEFIT[year];
  if (!ewni) {
    throw new UnsupportedUkTaxYearError(year, "England, Wales and Northern Ireland income tax");
  }
  // A year may lack the Scottish table (2027/28): Scottish figures are then refused on use,
  // through requireScottishRules, and every other figure still works.
  if (!ni) {
    throw new UnsupportedUkTaxYearError(year, "National Insurance");
  }
  if (!employerNi) {
    throw new UnsupportedUkTaxYearError(year, "employer National Insurance");
  }
  if (!studentLoans) {
    throw new UnsupportedUkTaxYearError(year, "student loan");
  }
  if (!hicbc) {
    throw new UnsupportedUkTaxYearError(year, "Child Benefit and HICBC");
  }
  const unverified = ruleUnverifiedNotes(year);
  const provisional = isProvisionalUkTaxYear(year);
  const announcedNotes = provisional ? ruleAnnouncedNotes(year) : [];
  return {
    year,
    ewni,
    scotland: scotland ?? null,
    ni,
    employerNi,
    studentLoans,
    savings: SAVINGS,
    savingsRates: SAVINGS_RATES[year],
    propertyRates: PROPERTY_RATES[year],
    dividends: DIVIDENDS[year],
    selfAssessment: SELF_ASSESSMENT,
    hicbc,
    giftAidGrossUp: 1.25,
    sources: ruleSourceUrls(year),
    ruleSources: ruleSourcesFor(year),
    pensionAnnualAllowance: PENSION_ANNUAL_ALLOWANCE[year],
    pensionLumpSumAllowance: PENSION_LUMP_SUM_ALLOWANCE[year],
    isaAllowance: ISA_ALLOWANCE,
    statePension: getUkStatePensionRules(year),
    taperEnd: ewni.personalAllowanceTaperStart + 2 * ewni.personalAllowance,
    verified: unverified.length === 0 && announcedNotes.length === 0,
    unverified,
    provisional,
    announced: announcedNotes,
  };
}

// ---------------------------------------------------------------------------
// Refusals: figures not published for a year (owner decision: refuse, never carry forward)
// ---------------------------------------------------------------------------

export type UkRefusalKind = "scottish-rates-not-published" | "student-loan-threshold-not-published";

/** A figure the engine will not estimate because its rate or threshold is not published. */
export interface UkRefusal {
  kind: UkRefusalKind;
  taxYear: string;
  /** One quiet line for the page or tool to show in place of the figure. */
  notice: string;
}

export const scottishRatesNotPublishedNotice = (taxYear: string): string =>
  `Scottish Income Tax rates for ${taxYear} are not published yet, so there is no estimate for this year.`;

export const studentLoanThresholdNotPublishedNotice = (taxYear: string): string =>
  `The ${taxYear} repayment threshold for this student loan plan is not published yet, so repayments are not included.`;

/** The refusal for a Scottish taxpayer in a year with no Scottish rates, or null. Never throws. */
export function scottishRatesRefusal(
  rules: UkTaxYearRules,
  region: UkTaxRegion | null | undefined,
): UkRefusal | null {
  if (region !== "SCOTLAND" || rules.scotland) {
    return null;
  }
  return {
    kind: "scottish-rates-not-published",
    taxYear: rules.year,
    notice: scottishRatesNotPublishedNotice(rules.year),
  };
}

/** The refusal for a student loan plan with no threshold for the year, or null. Never throws. */
export function studentLoanThresholdRefusal(
  rules: UkTaxYearRules,
  plan: UkStudentLoanPlanKey,
): UkRefusal | null {
  if (rules.studentLoans.plans[plan]) {
    return null;
  }
  return {
    kind: "student-loan-threshold-not-published",
    taxYear: rules.year,
    notice: studentLoanThresholdNotPublishedNotice(rules.year),
  };
}

/**
 * The refusal behind an engine error, for a caller that catches one: UnsupportedUkTaxYearError
 * for a missing Scottish table or student loan plan. Null for any other error.
 */
export function ukRefusalFromError(error: unknown): UkRefusal | null {
  if (!(error instanceof UnsupportedUkTaxYearError) || !error.table) {
    return null;
  }
  if (error.table === "Scottish income tax") {
    return {
      kind: "scottish-rates-not-published",
      taxYear: error.year,
      notice: scottishRatesNotPublishedNotice(error.year),
    };
  }
  if (error.table.startsWith("student loan ")) {
    return {
      kind: "student-loan-threshold-not-published",
      taxYear: error.year,
      notice: studentLoanThresholdNotPublishedNotice(error.year),
    };
  }
  return null;
}

/** The year's Scottish rates and bands. Throws when they are not published (a provisional year). */
export function requireScottishRules(rules: UkTaxYearRules): UKScotlandIncomeTaxYear {
  if (!rules.scotland) {
    throw new UnsupportedUkTaxYearError(rules.year, "Scottish income tax");
  }
  return rules.scotland;
}

/**
 * Rate of the residential finance-cost credit (ITTOIA 2005 s.274AA(5), s.274C(2)): the basic rate
 * up to 2026/27, the property basic rate from 2027/28 (FA 2026 Sch 1 para 40). A UK rate for every
 * taxpayer, Scottish ones included.
 */
export function financeCostCreditRate(rules: UkTaxYearRules): number {
  return rules.propertyRates?.basicRate ?? rules.ewni.basicRate;
}

/**
 * The property rates a taxpayer's property income takes, or null when it takes the same rates
 * as their other non-savings income: before 2027/28, and always for a Scottish taxpayer, whose
 * property income stays on the Scottish rates (Scotland Act 1998 s.80C(2B), FA 2026 Sch 1 para 55).
 */
export function propertyRatesFor(rules: UkTaxYearRules, region: UkTaxRegion): UkIncomeRates | null {
  return region === "SCOTLAND" ? null : rules.propertyRates;
}

// ---------------------------------------------------------------------------
// Calculators (pure; each takes the year's rules)
// ---------------------------------------------------------------------------

/** The Personal Savings Allowance by band, and the taxable income above which there is none. */
export function personalSavingsAllowanceBands(rules: UkTaxYearRules): {
  basic: number;
  higher: number;
  noneAbove: number;
} {
  return {
    basic: rules.savings.psaBasic,
    higher: rules.savings.psaHigher,
    noneAbove: rules.ewni.additionalRateThreshold,
  };
}

/**
 * Personal allowance after the taper: GBP1 lost per GBP2 of adjusted net
 * income above the taper start, taper floored to whole pounds, never below 0.
 */
export function calculatePersonalAllowanceForYear(
  adjustedNetIncome: number,
  rules: UkTaxYearRules,
): number {
  const { personalAllowance, personalAllowanceTaperStart } = rules.ewni;
  if (adjustedNetIncome <= personalAllowanceTaperStart) {
    return personalAllowance;
  }
  const taper = Math.floor((adjustedNetIncome - personalAllowanceTaperStart) / 2);
  return Math.max(0, personalAllowance - taper);
}

export interface IncomeTaxBandResult {
  name: string;
  rate: number;
  /** Taxable income falling in this band. */
  taxable: number;
  tax: number;
}

export interface IncomeTaxResult {
  total: number;
  bands: Array<IncomeTaxBandResult>;
}

export interface IncomeTaxBandLimit {
  name: string;
  rate: number;
  /** Taxable-income figure where the band starts. */
  lower: number;
  /** Where it ends; Infinity for the top band. */
  upper: number;
}

/**
 * The UK (England, Wales and Northern Ireland) Income Tax bands as taxable-income limits, with
 * any band extension (grossed-up Gift Aid, ITA 2007 s.414, or relief-at-source contributions,
 * FA 2004 s.192(4)) added to the basic and higher rate limits. `rates` charges the bands at other
 * rates (savings, property or dividend rates), which use the same limits (ITA 2007 s.11C, s.11CA,
 * s.13). Savings and dividends use these limits in every region (ITA 2007 s.11A).
 */
export function ukIncomeTaxBandLimits(
  rules: UkTaxYearRules,
  bandExtension = 0,
  rates: UkIncomeRates = rules.ewni,
): Array<IncomeTaxBandLimit> {
  const ext = Math.max(0, bandExtension);
  const e = rules.ewni;
  const basicTop = e.basicRateBandWidth + ext;
  const higherTop = e.additionalRateThreshold + ext;
  return [
    { name: "Basic", rate: rates.basicRate, lower: 0, upper: basicTop },
    { name: "Higher", rate: rates.higherRate, lower: basicTop, upper: higherTop },
    {
      name: "Additional",
      rate: rates.additionalRate,
      lower: higherTop,
      upper: Number.POSITIVE_INFINITY,
    },
  ];
}

/**
 * The year's Income Tax bands for non-savings income in a region, as taxable-income limits, with
 * any band extension applied as described on calculateIncomeTaxOnTaxable. The one place the band
 * limits are worked out. `rates` applies to England, Wales and NI bands only.
 */
export function incomeTaxBandLimits(
  rules: UkTaxYearRules,
  region: UkTaxRegion,
  bandExtension = 0,
  rates?: UkIncomeRates,
): Array<IncomeTaxBandLimit> {
  if (region !== "SCOTLAND") {
    return ukIncomeTaxBandLimits(rules, bandExtension, rates);
  }
  const ext = Math.max(0, bandExtension);
  const bands = requireScottishRules(rules).bands;
  // The basic band is identified by its 20% rate, not its display name: the statute does
  // not define Scottish band names, and a rename must not silently disable the extension.
  const basicIdx = bands.findIndex((b) => b.rate === 0.2);
  if (basicIdx < 0) {
    throw new Error("Scottish income tax bands have no 20% (basic rate) band");
  }
  return bands.map((band, i) => ({
    name: band.name,
    rate: band.rate,
    lower: band.from + (i > basicIdx ? ext : 0),
    upper: band.to === null ? Number.POSITIVE_INFINITY : band.to + (i >= basicIdx ? ext : 0),
  }));
}

/**
 * The dividend bands: the UK band limits (any region, ITA 2007 s.13 and s.11A) at the year's
 * dividend ordinary, upper and additional rates.
 */
export function dividendBandLimits(
  rules: UkTaxYearRules,
  bandExtension = 0,
): Array<IncomeTaxBandLimit> {
  return ukIncomeTaxBandLimits(rules, bandExtension, rules.dividends);
}

/**
 * Income tax on taxable income (income after the personal allowance).
 *
 * EWNI: basic rate up to basicRateBandWidth + ext, higher rate up to
 * additionalRateThreshold + ext (a taxable-income figure: 125,140 from 2023/24,
 * 150,000 before), additional rate above.
 * Scotland: walks rules.scotland.bands. `bandExtension` (grossed-up Gift Aid,
 * ITA 2007 s.414(2)(b)) raises "the upper limit for the Scottish basic rate and
 * the limits for any Scottish rates above the Scottish basic rate": the upper
 * limit of the 20% (basic rate) band and every limit (lower and upper) of the bands
 * after it. Bands before Basic (Starter) are unchanged.
 * `rates` (England, Wales and NI bands only) charges the bands at other rates: the savings or
 * property rates, which use the same band limits as the main rates (ITA 2007 s.11C, s.11CA).
 */
export function calculateIncomeTaxOnTaxable(
  taxable: number,
  rules: UkTaxYearRules,
  region: UkTaxRegion,
  opts: { bandExtension?: number; rates?: UkIncomeRates } = {},
): IncomeTaxResult {
  const income = Math.max(0, taxable);
  const raw = incomeTaxBandLimits(rules, region, opts.bandExtension, opts.rates).map((band) => {
    const inBand = Math.max(0, Math.min(income, band.upper) - band.lower);
    return { name: band.name, rate: band.rate, taxable: inBand, tax: inBand * band.rate };
  });

  return {
    total: roundPence(raw.reduce((sum, b) => sum + b.tax, 0)),
    bands: raw.map((b) => ({ ...b, taxable: roundPence(b.taxable), tax: roundPence(b.tax) })),
  };
}

/**
 * Income tax on non-savings income before the personal allowance (for example a pension and the
 * State Pension): the allowance after the 100,000 taper (`calculatePersonalAllowanceForYear`,
 * with the income as adjusted net income), then the region's bands on what is left
 * (`calculateIncomeTaxOnTaxable`).
 */
export function calculateIncomeTaxOnNonSavingsIncome(
  income: number,
  rules: UkTaxYearRules,
  region: UkTaxRegion,
): number {
  const total = Math.max(0, income);
  const allowance = calculatePersonalAllowanceForYear(total, rules);
  return calculateIncomeTaxOnTaxable(Math.max(0, total - allowance), rules, region).total;
}

/**
 * The tax-free share of a pension lump sum, 25%: "You can usually take up to 25% of the amount
 * built up in any pension as a tax-free lump sum" (https://www.gov.uk/tax-on-pension/tax-free,
 * read 2026-11-24). For an uncrystallised funds pension lump sum it is "the 25% tax-free part"
 * (https://www.gov.uk/tax-on-your-private-pension/lump-sum-allowance, read 2026-11-24).
 */
const PENSION_TAX_FREE_SHARE = 0.25;

/**
 * The tax-free part of a pension lump sum: 25% of `amount`, never more than what is left of the
 * lump sum allowance (`remainingLumpSumAllowance`, `getUkPensionAllowances`), never below 0.
 * Rounded to pence. Serves both an uncrystallised funds pension lump sum (each withdrawal) and a
 * tax-free lump sum taken from the whole pot at once.
 */
export function calculatePensionTaxFreePart(
  amount: number,
  remainingLumpSumAllowance: number,
): number {
  const share = Math.max(0, amount) * PENSION_TAX_FREE_SHARE;
  return roundPence(Math.max(0, Math.min(share, remainingLumpSumAllowance)));
}

/**
 * What reaches a relief at source pension for a payment of `paidGbp`: the provider adds basic rate
 * relief, so the payment is grossed up by 1 / (1 - basic rate). The basic rate is the England, Wales
 * and NI one for every taxpayer, Scottish ones included (https://www.gov.uk/tax-on-your-private-pension/pension-tax-relief,
 * read 2026-11-25). Higher and additional rate relief, claimed through Self Assessment, is not
 * included. Rounded to pence; never below 0.
 */
export function reliefAtSourceGross(paidGbp: number, year: UkRatesYear): number {
  const rules = getUkTaxYearRules(year);
  return roundPence(Math.max(0, paidGbp) / (1 - rules.ewni.basicRate));
}

/**
 * Auto-enrolment qualifying earnings band, a year (DWP's annual review has kept it at these
 * figures). Not the National Insurance limits, which can differ.
 */
export const UK_PENSION_QUALIFYING_EARNINGS = { lower: 6240, upper: 50_270 } as const;

/** Pay inside the qualifying earnings band: what a qualifying-earnings scheme takes a percentage of. */
export function calculatePensionQualifyingEarnings(annualPay: number): number {
  const pay = Number.isFinite(annualPay) && annualPay > 0 ? annualPay : 0;
  const { lower, upper } = UK_PENSION_QUALIFYING_EARNINGS;
  return pay <= lower ? 0 : Math.min(pay, upper) - lower;
}

/** Class 1 employee NI on annual pay (annual method, category A). */
export function calculateEmployeeNi(pay: number, rules: UkTaxYearRules): number {
  const { primaryThreshold, upperEarningsLimit, mainRate, upperRate } = rules.ni.class1;
  if (pay <= primaryThreshold) {
    return 0;
  }
  const main = Math.min(pay, upperEarningsLimit) - primaryThreshold;
  const upper = Math.max(0, pay - upperEarningsLimit);
  return roundPence(main * mainRate + upper * upperRate);
}

/** Class 4 NI on annual self-employed profits. */
export function calculateClass4Ni(profit: number, rules: UkTaxYearRules): number {
  const { lowerProfitsLimit, upperProfitsLimit, mainRate, upperRate } = rules.ni.class4;
  if (profit <= lowerProfitsLimit) {
    return 0;
  }
  const main = Math.min(profit, upperProfitsLimit) - lowerProfitsLimit;
  const upper = Math.max(0, profit - upperProfitsLimit);
  return roundPence(main * mainRate + upper * upperRate);
}

/**
 * Class 1 employee NI at the main primary rate only: pay between the primary threshold and the
 * upper earnings limit (annual method, category A). The part above the UEL, at the upper rate, is
 * left out: the Class 4 annual maximum counts Class 1 "paid at the main primary percentage".
 */
export function calculateClass1AtMainRate(
  pay: number,
  class1: Pick<
    UkTaxYearRules["ni"]["class1"],
    "primaryThreshold" | "upperEarningsLimit" | "mainRate"
  >,
): number {
  const { primaryThreshold, upperEarningsLimit, mainRate } = class1;
  const band = Math.min(Number.isFinite(pay) ? pay : 0, upperEarningsLimit) - primaryThreshold;
  return roundPence(Math.max(0, band) * mainRate);
}

export interface Class4AnnualMaximumInput {
  /** Profits for Class 4 for the year. */
  profits: number;
  /** Primary Class 1 paid at the main primary percentage for the year. */
  class1AtMainRate: number;
  lowerProfitsLimit: number;
  upperProfitsLimit: number;
  /** The main Class 4 percentage (6% from 2024/25). */
  mainRate: number;
  /** The Class 4 rate above the upper profits limit (2%). */
  upperRate: number;
  /** To 2023/24 only: Class 2 paid for the year. 0 from 2024/25. */
  class2Paid?: number;
  /** To 2023/24 only: 53 times the weekly Class 2 rate (Step Three). 0 from 2024/25. */
  class2For53Weeks?: number;
}

/** A rate as a working writes it, to 2 decimal places at most: 0.06 is "6%", 0.0973 is "9.73%". */
function percentText(rate: number): string {
  return `${Number((rate * 100).toFixed(2))}%`;
}

/**
 * The amounts reg 100(3) works with, unrounded, so a working can show how the maximum is reached.
 * In Cases 2 and 3 the maximum is `step4 + step8 + step9` (rounded once, to the penny), where
 * `step4 = max(0, step2 + class2For53Weeks - class1AtMainRate - class2Paid)`. In Case 1 it is
 * Step Four itself, and Steps Five to Nine are not used.
 */
export interface Class4AnnualMaximumSteps {
  /** The main Class 4 percentage Steps Two and Five use, as written: "6%", "9.73%". */
  mainPercentText: string;
  /** The upper Class 4 percentage Steps Eight and Nine use, as written: "2%". */
  upperPercentText: string;
  /** The upper less the lower profits limit (Step One). */
  step1: number;
  /** Step Two: the upper less the lower profits limit, at the main Class 4 percentage. */
  step2: number;
  /** To 2023/24 only (Step Three): 53 weeks of Class 2. 0 from 2024/25. */
  class2For53Weeks: number;
  /** The primary Class 1 at the main primary percentage that Step Four takes away. */
  class1AtMainRate: number;
  /** To 2023/24 only: the Class 2 paid that Step Four takes away. 0 from 2024/25. */
  class2Paid: number;
  /** Step Four, nil when negative (Case 3). */
  step4: number;
  /** Step Seven: the profit in the main band that Step Four does not cover, nil when negative. */
  step7: number;
  /** Step Eight: Step Seven at the upper Class 4 percentage. */
  step8: number;
  /** The profit above the upper profits limit, which Step Nine charges. */
  profitsAboveUpperLimit: number;
  /** Step Nine: the profit above the upper profits limit at the upper Class 4 percentage. */
  step9: number;
}

export interface Class4AnnualMaximum {
  /** The most Class 4 that is payable for the year, to the penny. */
  maximum: number;
  /** Which Case of Step Four applied (reg 100(3)). */
  case: 1 | 2 | 3;
  /** The amounts the maximum is worked out from. */
  steps: Class4AnnualMaximumSteps;
}

/**
 * The annual maximum of Class 4 contributions for someone who also pays primary Class 1: the
 * Social Security (Contributions) Regulations 2001, reg 100(3). From 6 April 2024 (SI 2024/377,
 * National Insurance Contributions (Reduction in Rates) Act 2024) there is no Class 2 element and
 * Step Three is omitted; to 2023/24 Step Three adds 53 weeks of Class 2 and Step Four and Case 1
 * count the Class 2 paid. Class 4 due is the lesser of the Class 4 on the profits and this maximum.
 * Read 2026-12-03: https://www.legislation.gov.uk/uksi/2001/1004/regulation/100 and
 * https://www.legislation.gov.uk/uksi/2001/1004/regulation/100/2023-04-06; HMRC NIM24175 to NIM24188.
 * For 2022/23 the Health and Social Care Levy (Repeal) Act 2022, Sch para 6(2), reads reg 100(3)
 * with 9.73% in Steps Two and Five and 2.73% in Steps Eight and Nine (read 2026-12-04:
 * https://www.legislation.gov.uk/ukpga/2022/43/schedule/paragraph/6), the engine's 2022/23 rates.
 */
export function calculateClass4AnnualMaximum(input: Class4AnnualMaximumInput): Class4AnnualMaximum {
  const { lowerProfitsLimit: lpl, upperProfitsLimit: upl, mainRate, upperRate } = input;
  const profits = Math.max(0, input.profits);
  const class1 = Math.max(0, input.class1AtMainRate);
  const class2Paid = Math.max(0, input.class2Paid ?? 0);
  const class2For53Weeks = Math.max(0, input.class2For53Weeks ?? 0);
  // Steps One to Three.
  const step1 = upl - lpl;
  const step2 = step1 * mainRate;
  const step3 = step2 + class2For53Weeks;
  // Step Four and its three Cases.
  const step4Raw = step3 - (class2Paid + class1);
  const class4AtMainRate = Math.max(0, Math.min(profits, upl) - lpl) * mainRate;
  // Case 1 needs Step Four positive too; more than a sum of amounts never below 0 already is.
  const case1 = step4Raw > class1 + class2Paid + class4AtMainRate;
  const step4 = Math.max(0, step4Raw);
  // Steps Five to Nine (not used in Case 1).
  const step5 = step4 / mainRate;
  const step6 = Math.max(0, Math.min(upl, profits) - lpl);
  const step7 = Math.max(0, step6 - step5);
  const step8 = step7 * upperRate;
  const profitsAboveUpperLimit = Math.max(0, profits - upl);
  const step9 = profitsAboveUpperLimit * upperRate;
  const steps: Class4AnnualMaximumSteps = {
    mainPercentText: percentText(mainRate),
    upperPercentText: percentText(upperRate),
    step1,
    step2,
    class2For53Weeks,
    class1AtMainRate: class1,
    class2Paid,
    step4,
    step7,
    step8,
    profitsAboveUpperLimit,
    step9,
  };
  if (case1) {
    return { maximum: roundPence(step4Raw), case: 1, steps };
  }
  return { maximum: roundPence(step4 + step8 + step9), case: step4Raw > 0 ? 2 : 3, steps };
}

/**
 * Employer NI saved by salary sacrifice: the sacrificed amount that would have
 * been above the secondary threshold, times the secondary rate.
 */
export function calculateEmployerNiSaving(
  gross: number,
  sacrifice: number,
  rules: UkTaxYearRules,
): number {
  if (gross <= 0 || sacrifice <= 0) {
    return 0;
  }
  const { secondaryThreshold, rate } = rules.employerNi;
  const eligible = Math.min(sacrifice, Math.max(0, gross - secondaryThreshold));
  return roundPence(eligible * rate);
}

export type UkStudentLoanPlanKey = keyof UKStudentLoanYear["plans"];

/** True when the year lists the plan and collects repayments on it (not Plan 5 before 2026/27). */
export function isStudentLoanRepayable(rules: UkTaxYearRules, plan: UkStudentLoanPlanKey): boolean {
  const entry = rules.studentLoans.plans[plan];
  return entry !== undefined && entry.noRepaymentDue !== true;
}

/**
 * Annual student loan repayment: plan rate on pay above the plan threshold. 0 in a year that
 * collects nothing on the plan (`noRepaymentDue`).
 */
export function calculateStudentLoanRepayment(
  pay: number,
  plan: UkStudentLoanPlanKey,
  rules: UkTaxYearRules,
): number {
  const entry = rules.studentLoans.plans[plan];
  if (!entry) {
    throw new UnsupportedUkTaxYearError(rules.year, `student loan ${plan}`);
  }
  if (entry.noRepaymentDue || pay <= entry.threshold) {
    return 0;
  }
  return roundPence((pay - entry.threshold) * entry.rate);
}
