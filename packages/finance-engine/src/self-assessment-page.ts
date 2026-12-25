/**
 * The Self Assessment pages as one selector each (E12 S13 PR 2): what web's list page
 * (`TaxContainer`, `TaxHeadline`, `TaxIncomeSectionCard`, `TaxReservePanel`,
 * `PaymentsOnAccountCard`, `features/tax/linkedAccounts.ts`, `hooks/taxYears.ts`,
 * `source-pages.ts`) and its source pages (`TaxSourceContainer`) worked out outside the engine,
 * moved here unchanged so web and the phone show the same figures. Every amount, rounding and date
 * a page shows comes out of `selectSelfAssessmentPage` or `selectSelfAssessmentSource`; a renderer
 * only formats. Words stay with each app.
 */

import { selectTaxYearBars } from "./bar-history.js";
import type { HistoryBar } from "./bar-history.js";
import { class4AnnualMaximumNote } from "./class4-annual-maximum-note.js";
import {
  calculateUKTax,
  getRecordAnnualTotalForTaxYear,
  getTaxYearForRecordDate,
  incomeOutsidePaye,
  isPersonalPensionRecord,
  isRecordActiveInTaxYear,
  recordedTotalsForTaxYear,
  rentalSharesFromAccounts,
} from "./tax-calculator.js";
import type {
  PensionPaymentsRelief,
  RentalShareAccount,
  RentalShares,
  TaxCalculationResult,
  TaxRecordFields,
  TaxSource,
} from "./tax-calculator.js";
import {
  calculateEstimatedTax,
  estimateInputsFor,
  estimateOptionsFor,
  isLegacySalaryRecord,
} from "./tax-estimate-inputs.js";
import type { TaxEstimateFacts, TaxEstimateMissingFact } from "./tax-estimate-inputs.js";
import { SUPPORTED_UK_TAX_YEARS } from "./types.js";
import {
  calculateSelfAssessmentPayments,
  compareExpensesWithAllowance,
} from "./uk-self-assessment.js";
import type { AllowanceComparison, PaymentsOnAccountReason } from "./uk-self-assessment.js";
import { getLatestSupportedUkTaxYear, isSupportedUkTaxYear } from "./uk-tax-year-calendar.js";
import {
  getUkTaxYearRules,
  PENSION_RELIEF_BASIC_AMOUNT_GBP,
  reliefAtSourceGrossUp,
  resolveUkTaxYear,
  roundPence,
  scottishRatesRefusal,
} from "./uk-tax-year.js";

// ---------------------------------------------------------------------------
// Tax years
// ---------------------------------------------------------------------------

/** The income sources with their own page, in the order the list page shows them. */
export const SELF_ASSESSMENT_SOURCE_ORDER = ["self-employed", "rental", "savings", "paye"] as const;

/**
 * The current tax year, any year a record is dated in, and any year up to the current one that a
 * record counts in: a monthly record runs on past the year it started. Limited to years the engine
 * supports (E22).
 */
export function availableTaxYears(
  records: ReadonlyArray<TaxRecordFields>,
  currentTaxYear: string,
): Array<string> {
  const dated = new Set([currentTaxYear, ...records.map((r) => getTaxYearForRecordDate(r.date))]);
  // "2026/27" sorts by its first year.
  return SUPPORTED_UK_TAX_YEARS.filter(
    (year) =>
      dated.has(year) ||
      (year <= currentTaxYear &&
        records.some((r) => r.frequency === "monthly" && isRecordActiveInTaxYear(r, year))),
  ).sort();
}

export function offeredTaxYears(
  records: ReadonlyArray<TaxRecordFields>,
  currentTaxYear: string,
): Array<string> {
  const upToCurrent = SUPPORTED_UK_TAX_YEARS.filter((year) => year <= currentTaxYear);
  return Array.from(
    new Set<string>([...upToCurrent, ...availableTaxYears(records, currentTaxYear)]),
  ).sort();
}

/**
 * The year to show: the chosen one when it is on offer, else the current year, else the latest
 * year on offer.
 */
export function resolveSelectedTaxYear(
  chosen: string | null,
  years: ReadonlyArray<string>,
  currentTaxYear: string,
): string {
  if (chosen && years.includes(chosen)) {
    return chosen;
  }
  return years.includes(currentTaxYear) ? currentTaxYear : (years.at(-1) ?? currentTaxYear);
}

export { taxYearToParam } from "./uk-tax-year-calendar.js";

/** The tax year in a `?year=2026-27` param, or null when it is missing or not a supported year. */
export function taxYearFromParam(param: string | null | undefined): string | null {
  if (!param || !/^\d{4}-\d{2}$/.test(param)) {
    return null;
  }
  const year = param.replace("-", "/");
  return isSupportedUkTaxYear(year) ? year : null;
}

// ---------------------------------------------------------------------------
// The estimate for each year
// ---------------------------------------------------------------------------

export interface SelfAssessmentEstimates {
  /** The estimate for each year that has one. */
  results: Record<string, TaxCalculationResult>;
  /** The facts each unknown year is missing. */
  missing: Record<string, Array<TaxEstimateMissingFact>>;
  /** The refusal line for each year whose rates are not published for the person. */
  refused: Record<string, string>;
}

/**
 * The engine's one rule (`estimateInputsFor`) for each year on offer: a self-employed person's
 * salary is not PAYE pay, and a year whose estimate depends on a fact not set has no figure. A
 * year the engine does not support is skipped, since `calculateUKTax` throws for it (E22).
 */
export function selfAssessmentEstimates(
  facts: TaxEstimateFacts,
  records: ReadonlyArray<TaxRecordFields>,
  years: ReadonlyArray<string>,
): SelfAssessmentEstimates {
  const results: Record<string, TaxCalculationResult> = {};
  const missing: Record<string, Array<TaxEstimateMissingFact>> = {};
  const refused: Record<string, string> = {};
  for (const year of years) {
    if (!isSupportedUkTaxYear(year)) {
      continue;
    }
    const inputs = estimateInputsFor(facts, records, year);
    if (inputs.status === "known") {
      results[year] = calculateEstimatedTax(inputs);
    } else if (inputs.status === "refused") {
      refused[year] = inputs.refusal.notice;
    } else {
      missing[year] = inputs.missing;
    }
  }
  return { results, missing, refused };
}

// ---------------------------------------------------------------------------
// The hero and the strip
// ---------------------------------------------------------------------------

/** The bill for tax year "2026/27" is due on 31 January after it ends: "2028-01-31". */
export function selfAssessmentBillDueDate(taxYear: string): string {
  // A calendar date, so no time zone can move the day.
  const start = Number.parseInt(taxYear.split("/")[0] ?? "", 10);
  return `${start + 2}-01-31`;
}

/** Whether the estimate used the trading or property allowance in place of the recorded costs. */
export interface AllowancesUsed {
  trading: boolean;
  property: boolean;
}

export function allowancesUsed(
  result: Pick<TaxCalculationResult, "tradingAllowanceUsed" | "propertyAllowanceUsed"> | undefined,
): AllowancesUsed {
  return {
    trading: (result?.tradingAllowanceUsed ?? 0) > 0,
    property: (result?.propertyAllowanceUsed ?? 0) > 0,
  };
}

export interface SelfAssessmentHeadline {
  /** True when there is an estimate with income outside PAYE: the bill and strip show. */
  hasIncome: boolean;
  /** The estimated bill in whole pounds, never below 0. */
  bill: number;
  /** Income outside PAYE before expenses, in whole pounds, as the estimate taxes it. */
  income: number;
  /** Expenses as the estimate counts them, in whole pounds. */
  costs: number;
  /** Income less expenses in whole pounds; null when no expenses are recorded. */
  incomeAfterExpenses: number | null;
  /** When the bill is due, "YYYY-MM-DD". */
  billDue: string;
  /** True when the January payment includes a first payment on account. */
  paymentsOnAccountDue: boolean;
  allowances: AllowancesUsed;
}

/**
 * The hero and strip: the bill, income outside PAYE before and after expenses as the engine
 * taxes them (`incomeOutsidePaye`: rent at the person's share, ISA interest left out), and the
 * due date. Never a sum of the records.
 */
export function selfAssessmentHeadline(
  result: TaxCalculationResult | undefined,
  taxYear: string,
): SelfAssessmentHeadline {
  const totals = result ? incomeOutsidePaye(result) : { income: 0, costs: 0 };
  const costs = Math.round(totals.costs);
  return {
    hasIncome: totals.income > 0 && result !== undefined,
    bill: Math.max(0, Math.round(result?.netAdditionalTaxToPay ?? 0)),
    income: Math.round(totals.income),
    costs,
    incomeAfterExpenses: costs === 0 ? null : Math.round(totals.income - costs),
    billDue: selfAssessmentBillDueDate(taxYear),
    paymentsOnAccountDue: result?.payments.paymentsOnAccountDue ?? false,
    allowances: allowancesUsed(result),
  };
}

/**
 * Income outside PAYE before expenses for each tax year up to this one that has records counting
 * in it, as the strip shows the year on the page. The years between the ones on offer are here too:
 * a monthly record runs through years it is not dated in. A year with no estimate has no figure.
 */
export function selfAssessmentIncomeBars(
  facts: TaxEstimateFacts,
  records: ReadonlyArray<TaxRecordFields>,
  currentTaxYear: string,
): Array<HistoryBar> {
  const outsidePaye = records.filter((r) => r.source !== "paye" && !isPersonalPensionRecord(r));
  const years = SUPPORTED_UK_TAX_YEARS.filter(
    (year) => year <= currentTaxYear && outsidePaye.some((r) => isRecordActiveInTaxYear(r, year)),
  );
  const { results } = selfAssessmentEstimates(facts, records, years);
  return selectTaxYearBars(
    Object.fromEntries(
      Object.entries(results).map(([year, result]) => [
        year,
        selfAssessmentHeadline(result, year).income,
      ]),
    ),
    currentTaxYear,
  );
}

// ---------------------------------------------------------------------------
// Income sources
// ---------------------------------------------------------------------------

export interface SelfAssessmentSourceSummary {
  /** Records from the source active in the year. */
  count: number;
  /** The year's income less expenses from those records. */
  net: number;
}

/** What a record is listed under: its source, or `pension` for a payment into the person's own pension. */
export type TaxRecordGroup = TaxSource | "pension";

/** A pension payment is filed under savings but belongs to no income, so it is listed on its own. */
export const recordGroup = (record: { source: TaxSource; category: string }): TaxRecordGroup =>
  isPersonalPensionRecord(record) ? "pension" : record.source;

/** One source's record count and income less expenses for the year. */
export function selfAssessmentSourceSummary(
  records: ReadonlyArray<TaxRecordFields>,
  source: TaxSource,
  taxYear: string,
): SelfAssessmentSourceSummary {
  const inSource = records.filter(
    (r) => recordGroup(r) === source && isRecordActiveInTaxYear(r, taxYear),
  );
  const net = inSource.reduce((sum, r) => {
    const yearly = getRecordAnnualTotalForTaxYear(r, taxYear);
    return r.type === "income" ? sum + yearly : sum - yearly;
  }, 0);
  return { count: inSource.length, net };
}

export interface SelfAssessmentSourceRow extends SelfAssessmentSourceSummary {
  source: TaxSource;
  /**
   * Whether the row shows its figure. With one source outside PAYE, its income less expenses is
   * the strip's "Income after expenses", so the row leaves the figure to the strip.
   */
  showTotal: boolean;
}

/** The income sources list: each source with records in the year, in the page's order. */
export function selfAssessmentSourceRows(
  records: ReadonlyArray<TaxRecordFields>,
  taxYear: string,
): Array<SelfAssessmentSourceRow> {
  const nonPayeSources = new Set<TaxSource>();
  for (const r of records) {
    const group = recordGroup(r);
    if (group !== "paye" && group !== "pension" && isRecordActiveInTaxYear(r, taxYear)) {
      nonPayeSources.add(group);
    }
  }
  const rows: Array<SelfAssessmentSourceRow> = [];
  for (const source of SELF_ASSESSMENT_SOURCE_ORDER) {
    const summary = selfAssessmentSourceSummary(records, source, taxYear);
    if (summary.count > 0) {
      rows.push({
        source,
        ...summary,
        showTotal: source === "paye" || nonPayeSources.size > 1,
      });
    }
  }
  return rows;
}

// ---------------------------------------------------------------------------
// The workings
// ---------------------------------------------------------------------------

export type SelfAssessmentWorkingKey =
  | "salary"
  | "selfEmployedProfit"
  | "rentalProfitShare"
  | "savingsAndDividends"
  | "totalIncome"
  | "personalAllowance"
  | "taxableIncome"
  | "salaryTax"
  | "selfEmployedTax"
  | "allowanceTaperTax"
  | "class4"
  | "rentalTax"
  | "section24Credit"
  | "savingsTax"
  | "dividendTax"
  | "pensionRelief"
  | "taxForYear"
  | "payeTaken"
  | "bill";

export interface SelfAssessmentWorkingRow {
  key: SelfAssessmentWorkingKey;
  /**
   * Pounds as the engine gives them, shown to the whole pound; null when the salary is not set.
   * The PAYE lines (`salaryTax`, `taxForYear`, `payeTaken`) are already whole pounds.
   */
  amount: number | null;
  emphasis: "none" | "subtotal" | "total";
}

/**
 * The Personal Allowance taper line: `in-band` from the taper start to the taper end, both
 * included (£100,000 to £125,140 in the latest supported year); `approaching` from £90,000 up to
 * the taper start.
 */
export interface TaperNote {
  kind: "in-band" | "approaching";
  /** Total income, less the pension payments that get relief (adjusted net income). */
  totalIncome: number;
  /** True when pension payments came off it. */
  afterPensionPayments?: true;
}

const LATEST_RULES = getUkTaxYearRules(getLatestSupportedUkTaxYear());
/** Where the Personal Allowance starts to reduce, in the latest supported year (copy audit ruling 6). */
export const TAPER_NOTE_START = LATEST_RULES.ewni.personalAllowanceTaperStart;
/** Where the Personal Allowance is gone, in the latest supported year. */
export const TAPER_NOTE_END = LATEST_RULES.taperEnd;
/** From here the taper line says the allowance reduces above the taper start. */
export const TAPER_NOTE_FROM = 90_000;

export function personalAllowanceTaperNote(income: number, relieved = 0): TaperNote | null {
  const totalIncome = income - relieved;
  if (totalIncome < TAPER_NOTE_FROM || totalIncome > TAPER_NOTE_END) {
    return null;
  }
  const note: TaperNote = {
    kind: totalIncome >= TAPER_NOTE_START ? "in-band" : "approaching",
    totalIncome,
  };
  return relieved > 0 ? { ...note, afterPensionPayments: true } : note;
}

/** What the workings say about the year's payments into the person's own pension. */
export interface PensionPaymentsNote extends PensionPaymentsRelief {
  /** The Personal Allowance after the relief, when the relief changed it. */
  allowanceAfter: number | null;
  /** The top-up on the part that gets relief. */
  topUp: number;
  /** The payments, with the top-up, are over what gets relief. */
  overLimit: boolean;
  /** What gets relief however low the year's earnings are (FA 2004 s.190(3)). */
  basicAmount: number;
  /**
   * The year's standard annual allowance, when the payments that get relief and any logged employee
   * pension come to more. `towardsAllowance` is what they come to.
   */
  annualAllowance: number | null;
  towardsAllowance: number;
}

/** A payment into the person's own pension with the provider's basic rate top-up: `paid` / 0.8. */
export function pensionPaymentWithTopUp(paid: number, taxYear: string): number {
  return roundPence(paid * reliefAtSourceGrossUp(getUkTaxYearRules(resolveUkTaxYear(taxYear))));
}

/** A year's payments into the person's own pension, as the page lists them. */
export interface PensionPaymentsSummary {
  paid: number;
  topUp: number;
  withTopUp: number;
  /** What they do to the estimate; null when there is none. */
  note: PensionPaymentsNote | null;
}

/** The year's pension payments, known with or without an estimate; null when there are none. */
export function pensionPaymentsSummary(
  records: ReadonlyArray<TaxRecordFields>,
  taxYear: string,
  result: TaxCalculationResult | undefined,
): PensionPaymentsSummary | null {
  const paid = roundPence(
    records
      .filter(isPersonalPensionRecord)
      .reduce((sum, r) => sum + getRecordAnnualTotalForTaxYear(r, taxYear), 0),
  );
  if (paid <= 0) {
    return null;
  }
  const withTopUp = pensionPaymentWithTopUp(paid, taxYear);
  return {
    paid,
    topUp: roundPence(withTopUp - paid),
    withTopUp,
    note: result ? pensionPaymentsNote(result) : null,
  };
}

/** The pension payments' figures for the workings and the page, or null when there are none. */
export function pensionPaymentsNote(result: TaxCalculationResult): PensionPaymentsNote | null {
  const relief = result.pensionPayments;
  if (relief.paid <= 0) {
    return null;
  }
  const towardsAllowance = relief.relieved + result.payeExpenses;
  const allowance = getUkTaxYearRules(resolveUkTaxYear(result.taxYear)).pensionAnnualAllowance;
  return {
    ...relief,
    allowanceAfter:
      result.personalAllowance === relief.allowanceWithout ? null : result.personalAllowance,
    topUp: roundPence(
      relief.relieved -
        relief.relieved /
          reliefAtSourceGrossUp(getUkTaxYearRules(resolveUkTaxYear(result.taxYear))),
    ),
    overLimit: relief.withTopUp > relief.relieved,
    basicAmount: PENSION_RELIEF_BASIC_AMOUNT_GBP,
    annualAllowance: towardsAllowance > allowance ? allowance : null,
    towardsAllowance,
  };
}

export interface SelfAssessmentWorkings {
  rows: Array<SelfAssessmentWorkingRow>;
  /** PAYE tax expected to be repaid, when there is any. */
  repayment: number | null;
  /**
   * What the repayment comes from: the pension relief when there would be none without it, else the
   * mortgage interest credit.
   */
  repaymentFrom: "mortgageCredit" | "pensionRelief";
  /** The year's payments into the person's own pension, or null when there are none. */
  pension: PensionPaymentsNote | null;
  /** The engine's Class 4 annual maximum sentence, when it applies. */
  class4Note: string | null;
  /** The property allowance was used, so finance costs brought forward are not used this year. */
  allowanceIgnoresBroughtForward: boolean;
  /** Mortgage interest carried forward to next year, when there is any. */
  financeCostsCarriedForward: number | null;
  taper: TaperNote | null;
  /**
   * When the tax lines, each shown to the whole pound, do not add up to the figure they lead to
   * (the year's tax with a PAYE salary, otherwise the bill): what they add up to and that figure,
   * both in whole pounds, so the page can say the gap is rounding. Null when they add up.
   */
  rounding: WorkingsRounding | null;
}

/** The tax lines as shown add up to `linesTotal`; the figure they lead to shows `shown`. */
interface WorkingsRounding {
  linesTotal: number;
  shown: number;
}

/** Whole pounds as the pages show them: halves away from zero, as `Intl.NumberFormat` rounds. */
function shownPounds(value: number): number {
  const rounded = Math.round(Math.abs(value));
  return value < 0 && rounded !== 0 ? -rounded : rounded;
}

/**
 * The rounding gap between tax lines and the figure they lead to, or null when they add up as
 * shown. Each line and the figure is rounded to the pound on its own, so they can miss by up to
 * half a pound each: a gap over that is not rounding (a line the workings leave out), and is not
 * called rounding either.
 */
function workingsRounding(lines: ReadonlyArray<number>, figure: number): WorkingsRounding | null {
  const linesTotal = lines.reduce((sum, amount) => sum + shownPounds(amount), 0);
  const shown = shownPounds(figure);
  const gap = Math.abs(linesTotal - shown);
  if (gap === 0 || gap > Math.floor((lines.length + 1) / 2)) {
    return null;
  }
  return { linesTotal, shown };
}

/**
 * "How the estimate is worked out", line by line. `payeSalary` is the salary the page holds (null
 * when not known); `totalIncome` is the income the taper line names.
 */
export function selfAssessmentWorkings(
  result: TaxCalculationResult,
  payeSalary: number | null,
  totalIncome: number,
): SelfAssessmentWorkings {
  const row = (
    key: SelfAssessmentWorkingKey,
    amount: number | null,
    emphasis: SelfAssessmentWorkingRow["emphasis"] = "none",
  ): SelfAssessmentWorkingRow => ({ key, amount, emphasis });
  const { allowanceWithout } = result.pensionPayments;
  const rows: Array<SelfAssessmentWorkingRow> = [
    row(
      "salary",
      result.effectivePayeSalary > 0 || payeSalary !== null ? result.effectivePayeSalary : null,
    ),
    row("selfEmployedProfit", result.seProfit),
    row("rentalProfitShare", result.rentalProfitBeforeInterestShare),
    row("savingsAndDividends", result.savingsInterestGross + result.dividendIncomeGross),
    row("totalIncome", result.totalGrossIncome, "subtotal"),
    // As they are without any pension payment, like the tax lines below: the relief is one line.
    row("personalAllowance", allowanceWithout),
    row("taxableIncome", Math.max(0, result.totalGrossIncome - allowanceWithout)),
  ];
  const firstTaxLine = rows.length;
  // With a PAYE salary the workings show the tax on it and take it off again as the tax PAYE took,
  // so the bill adds up on screen (Marc, 21 Dec 2026, A6): the bill is the year's tax less the
  // PAYE tax (`netAdditionalTaxToPay`), and each line below the salary's is the tax its income adds.
  const withPaye = result.effectivePayeSalary > 0;
  const payeTax = Math.round(result.payeTaxDue);
  if (withPaye) {
    rows.push(row("salaryTax", payeTax));
  }
  rows.push(row("selfEmployedTax", result.seTaxDue));
  if (result.allowanceTaperTaxDue > 0) {
    rows.push(row("allowanceTaperTax", result.allowanceTaperTaxDue));
  }
  rows.push(
    row("class4", result.seClass4NIDue),
    row("rentalTax", result.rentalPropertyTaxDueBeforeCredit),
    row("section24Credit", -result.rentalPropertyTaxCredit),
  );
  if (result.savingsTaxDue > 0) {
    rows.push(row("savingsTax", result.savingsTaxDue));
  }
  if (result.dividendTaxDue > 0) {
    rows.push(row("dividendTax", result.dividendTaxDue));
  }
  const { extraRelief, relieved } = result.pensionPayments;
  if (extraRelief > 0) {
    rows.push(row("pensionRelief", -extraRelief));
  }
  if (withPaye) {
    // In whole pounds, so the year's tax less the PAYE tax is the bill as shown, to the pound.
    // With a repayment the bill is £0 and the year's tax is below the PAYE tax, by the repayment.
    const taxForYear =
      result.estimatedRepayment > 0
        ? Math.round(result.totalTaxDue)
        : Math.round(result.netAdditionalTaxToPay) + payeTax;
    rows.push(row("taxForYear", taxForYear, "subtotal"), row("payeTaken", 0 - payeTax));
  }
  rows.push(row("bill", result.netAdditionalTaxToPay, "total"));
  // The tax lines lead to the year's tax with a PAYE salary (the line after them), else the bill.
  const leadsTo = withPaye ? rows.length - 3 : rows.length - 1;
  const taxLines = rows.slice(firstTaxLine, leadsTo).map((line) => line.amount ?? 0);
  return {
    rows,
    repayment: result.estimatedRepayment > 0 ? result.estimatedRepayment : null,
    repaymentFrom:
      extraRelief > 0 && extraRelief >= result.estimatedRepayment
        ? "pensionRelief"
        : "mortgageCredit",
    pension: pensionPaymentsNote(result),
    class4Note: class4AnnualMaximumNote(result),
    allowanceIgnoresBroughtForward:
      result.propertyAllowanceUsed > 0 && result.financeCostsBroughtForward > 0,
    financeCostsCarriedForward:
      result.financeCostsCarriedForward > 0 ? result.financeCostsCarriedForward : null,
    taper: personalAllowanceTaperNote(totalIncome, relieved),
    rounding: workingsRounding(taxLines, rows[leadsTo]?.amount ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Payment dates
// ---------------------------------------------------------------------------

/** How the bill is paid: with two payments on account towards next year, or all at once. */
export type SelfAssessmentPaymentPlanKind = "paymentsOnAccount" | "allAtOnce";

export interface SelfAssessmentPaymentPlans {
  /**
   * The plan HMRC's rule expects (`calculateSelfAssessmentPayments`): payments on account when the
   * bill is £1,000 or more and no more than 80% of the year's tax was taken at source.
   */
  expected: SelfAssessmentPaymentPlanKind;
  /** Why the expected plan is the one expected. */
  reason: PaymentsOnAccountReason;
  /** The bill from which payments on account are asked for. */
  threshold: number;
  /**
   * The bill plus two payments on account towards next year, each half the bill: the bill and
   * the first half on 31 January, the second half on 31 July.
   */
  paymentsOnAccount: {
    january: { date: string; amount: number };
    july: { date: string; amount: number };
  };
  /** The bill alone, on 31 January, with nothing paid towards next year. */
  allAtOnce: { january: { date: string; amount: number } };
}

/**
 * Both ways of paying the estimated bill, for a page that lets the person look at either, and
 * which one the engine expects. The bill is rounded to the pound first, as on the hero. The
 * dates and the expected plan come from `calculateSelfAssessmentPayments`; each payment on
 * account is half the bill, to the penny. null when there is no bill or the year is not supported.
 */
export function selfAssessmentPaymentPlans(
  annualSelfAssessmentTax: number,
  taxYear: string,
  taxDeductedAtSource?: number,
): SelfAssessmentPaymentPlans | null {
  const bill = Math.max(0, Math.round(annualSelfAssessmentTax));
  if (bill <= 0 || !isSupportedUkTaxYear(taxYear)) {
    return null;
  }
  const schedule = calculateSelfAssessmentPayments({
    taxYear,
    bill,
    taxDeductedAtSource,
  });
  const half = roundPence(bill / 2);
  const january = schedule.january.date;
  return {
    expected: schedule.paymentsOnAccountDue ? "paymentsOnAccount" : "allAtOnce",
    reason: schedule.reason,
    threshold: schedule.threshold,
    paymentsOnAccount: {
      january: { date: january, amount: roundPence(bill + half) },
      july: { date: january.replace("-01-31", "-07-31"), amount: half },
    },
    allAtOnce: { january: { date: january, amount: bill } },
  };
}

// ---------------------------------------------------------------------------
// Rental shares, read from Accounts (owner decision 6)
// ---------------------------------------------------------------------------

/** The account fields the Self Assessment pages read for rental shares. */
export interface SelfAssessmentAccount extends RentalShareAccount {
  name?: string | null;
}

type WithId = SelfAssessmentAccount & { id: string };

const hasId = (a: SelfAssessmentAccount): a is WithId => typeof a.id === "string" && a.id !== "";

const isRentalProperty = (a: SelfAssessmentAccount) =>
  a.type === "Property" && a.accountSubtype === "rental";

const rentalRecordsInYear = <R extends TaxRecordFields>(
  records: ReadonlyArray<R>,
  taxYear: string,
) => records.filter((r) => r.source === "rental" && isRecordActiveInTaxYear(r, taxYear));

/** True for a rental record whose link names an account the shares know. */
const isLinked = (record: TaxRecordFields, shares: RentalShares) =>
  !!record.accountId && shares.byAccountId[record.accountId] !== undefined;

export type RentalShareNotice = "no-rental-property" | "shares-differ";

/**
 * Why unlinked rental records are counted in full, when they are: no rental property saved
 * (`no-rental-property`), or rental properties with different shares (`shares-differ`). null when
 * every rental record in the year is linked, or the one share of the rental properties applies.
 */
export function rentalShareNotice(
  accounts: ReadonlyArray<SelfAssessmentAccount>,
  records: ReadonlyArray<TaxRecordFields>,
  taxYear: string,
): RentalShareNotice | null {
  const shares = rentalSharesFromAccounts(accounts);
  const unlinked = rentalRecordsInYear(records, taxYear).some((r) => !isLinked(r, shares));
  if (!unlinked) {
    return null;
  }
  const { basis } = shares.unlinked;
  return basis === "only-rental" ? null : basis;
}

export interface RentalShareLine {
  accountId: string;
  name: string;
  sharePercent: number;
}

/**
 * The share each rental property or buy-to-let mortgage gives the year's rental records, read
 * from Accounts: each account a record is linked to, and the rental properties whose one share
 * the unlinked records use.
 */
export function rentalShareLines(
  accounts: ReadonlyArray<SelfAssessmentAccount>,
  records: ReadonlyArray<TaxRecordFields>,
  taxYear: string,
): Array<RentalShareLine> {
  const shares = rentalSharesFromAccounts(accounts);
  const inYear = rentalRecordsInYear(records, taxYear);
  const used = new Set(inYear.filter((r) => isLinked(r, shares)).map((r) => r.accountId));
  if (shares.unlinked.basis === "only-rental" && inYear.some((r) => !isLinked(r, shares))) {
    for (const a of accounts.filter(hasId).filter(isRentalProperty)) {
      used.add(a.id);
    }
  }
  const lines: Array<RentalShareLine> = [];
  for (const a of accounts) {
    // Every account used has a share: a linked record's, or a rental property's.
    const sharePercent = hasId(a) ? shares.byAccountId[a.id] : undefined;
    if (hasId(a) && used.has(a.id) && sharePercent !== undefined) {
      lines.push({
        accountId: a.id,
        name: a.name?.trim() || "Rental property",
        sharePercent,
      });
    }
  }
  return lines;
}

/**
 * The one share every rental record in the year uses, or null when they use different shares
 * (or there are none). The source page's allowance comparison names it.
 */
export function uniformRentalShare(
  accounts: ReadonlyArray<SelfAssessmentAccount>,
  records: ReadonlyArray<TaxRecordFields>,
  taxYear: string,
): number | null {
  const shares = rentalSharesFromAccounts(accounts);
  const used = new Set(
    rentalRecordsInYear(records, taxYear).map(
      (r) => (r.accountId ? shares.byAccountId[r.accountId] : undefined) ?? shares.unlinked.share,
    ),
  );
  const [only] = used;
  return used.size === 1 && only !== undefined ? only : null;
}

// ---------------------------------------------------------------------------
// The list page
// ---------------------------------------------------------------------------

/** The saved facts the pages read; `annualSalary` is the salary the page holds. */
export interface SelfAssessmentFacts {
  employmentType?: string | null;
  annualSalary: number | null;
  taxRegion?: string | null;
  /**
   * The saved pension method (true salary sacrifice, false net pay, null not answered). Under
   * salary sacrifice the logged pension lowers the Class 1 pay the Class 4 annual maximum assumes.
   */
  isSalarySacrifice?: boolean | null;
}

export interface SelfAssessmentPageInput<R extends TaxRecordFields> {
  records: ReadonlyArray<R>;
  accounts: ReadonlyArray<SelfAssessmentAccount>;
  facts: SelfAssessmentFacts;
  /** The year asked for (a source page's back link, or the year control); null for none. */
  chosenYear: string | null;
  currentTaxYear: string;
}

export interface SelfAssessmentPage<R extends TaxRecordFields> {
  /** The years on offer, oldest first. */
  years: Array<string>;
  recordYears: Array<string>;
  comparisonYears: Array<string>;
  /** The year shown. */
  taxYear: string;
  /** Every year's estimate, for "Year by year". */
  estimates: SelfAssessmentEstimates;
  /** The shown year's estimate; undefined when there is none. */
  result: TaxCalculationResult | undefined;
  /** The facts the shown year's estimate is missing, or null. */
  missing: Array<TaxEstimateMissingFact> | null;
  /** The shown year's refusal line, or null. */
  refusalNotice: string | null;
  headline: SelfAssessmentHeadline;
  /** The total income the taper line reads: the estimate's, else the salary held. */
  workingsTotalIncome: number;
  /** null when there is no estimate. */
  workings: SelfAssessmentWorkings | null;
  /** null when there is no estimate or no bill. */
  payments: SelfAssessmentPaymentPlans | null;
  sources: Array<SelfAssessmentSourceRow>;
  /** The year's payments into the person's own pension; null when there are none. */
  pension: PensionPaymentsSummary | null;
  /** Income by tax year; empty until three years have a figure. */
  incomeBars: Array<HistoryBar>;
  shareNotice: RentalShareNotice | null;
  /** The same notice for every year on offer that has one, by tax year (the tax pot reads it). */
  shareNotices: Partial<Record<string, RentalShareNotice>>;
  shareLines: Array<RentalShareLine>;
  /** True when any record is active in the shown year. */
  hasRecordsInYear: boolean;
  /** The sources the records drawer groups the year's records by, in the page's order. */
  recordSources: Array<TaxRecordGroup>;
  /** Records that count towards none of the years on offer, listed under every year. */
  otherDateRecords: Array<R>;
}

/**
 * The Self Assessment list page for one year: the years on offer, each year's estimate, and the
 * shown year's hero, strip, workings, payment dates, sources and rental share notice.
 */
export function selectSelfAssessmentPage<R extends TaxRecordFields>(
  input: SelfAssessmentPageInput<R>,
): SelfAssessmentPage<R> {
  const { records, accounts, facts, chosenYear, currentTaxYear } = input;
  const years = offeredTaxYears(records, currentTaxYear);
  const recordYears = availableTaxYears(records, currentTaxYear);
  const taxYear = resolveSelectedTaxYear(chosenYear, years, currentTaxYear);
  const estimates = selfAssessmentEstimates({ ...facts, accounts }, records, years);
  const result = estimates.results[taxYear];
  const isActive = (r: R) => isRecordActiveInTaxYear(r, taxYear);
  const workingsTotalIncome = result?.totalGrossIncome || (facts.annualSalary ?? 0);
  return {
    years,
    recordYears,
    comparisonYears: Array.from(new Set([...recordYears, taxYear])).sort(),
    taxYear,
    estimates,
    result,
    missing: estimates.missing[taxYear] ?? null,
    refusalNotice: estimates.refused[taxYear] ?? null,
    headline: selfAssessmentHeadline(result, taxYear),
    workingsTotalIncome,
    workings: result
      ? selfAssessmentWorkings(result, facts.annualSalary, workingsTotalIncome)
      : null,
    payments: result
      ? selfAssessmentPaymentPlans(result.netAdditionalTaxToPay, taxYear, result.payeTaxDue)
      : null,
    sources: selfAssessmentSourceRows(records, taxYear),
    pension: pensionPaymentsSummary(records, taxYear, result),
    incomeBars: selfAssessmentIncomeBars({ ...facts, accounts }, records, currentTaxYear),
    shareNotice: rentalShareNotice(accounts, records, taxYear),
    shareNotices: Object.fromEntries(
      years.flatMap((year) => {
        const notice = rentalShareNotice(accounts, records, year);
        return notice ? [[year, notice]] : [];
      }),
    ),
    shareLines: rentalShareLines(accounts, records, taxYear),
    hasRecordsInYear: records.some(isActive),
    recordSources: [...SELF_ASSESSMENT_SOURCE_ORDER, "pension" as const].filter((group) =>
      records.some((r) => recordGroup(r) === group && isActive(r)),
    ),
    otherDateRecords: records.filter(
      (r) => !years.some((year) => isRecordActiveInTaxYear(r, year)),
    ),
  };
}

// ---------------------------------------------------------------------------
// A source page
// ---------------------------------------------------------------------------

export interface SelfAssessmentSourceInput {
  source: TaxSource;
  records: ReadonlyArray<TaxRecordFields>;
  accounts: ReadonlyArray<SelfAssessmentAccount>;
  /** The saved facts; `annualSalary` is the saved salary. */
  facts: SelfAssessmentFacts;
  /** The `?year=` param as it is in the link. */
  yearParam: string | null | undefined;
  currentTaxYear: string;
}

export interface SelfAssessmentSourceComparison {
  value: AllowanceComparison;
  /** The allowance the estimate used; null when there is no estimate. */
  used: number | null;
}

export interface SelfAssessmentSource {
  years: Array<string>;
  taxYear: string;
  /** The estimate, when it can be worked out. */
  estimate: TaxCalculationResult | undefined;
  /**
   * The year's figures the comparison reads: the estimate when known, else the ledger worked out
   * with no salary (and under the other UK bands when a year has no Scottish rates). No tax figure
   * from the ledger is shown.
   */
  ledger: TaxCalculationResult;
  missing: Array<TaxEstimateMissingFact> | null;
  refusalNotice: string | null;
  /** The source's income and expenses for the year, before any allowance. */
  income: number;
  expenses: number;
  recordCount: number;
  /** The recorded expenses beside the trading or property allowance; null for other sources. */
  comparison: SelfAssessmentSourceComparison | null;
  /** The one share every rental record uses, or null. */
  rentalShare: number | null;
  /** Rental pages only: why unlinked records count in full. */
  shareNotice: RentalShareNotice | null;
}

/** One income source's page for a tax year from its `?year=` param. */
export function selectSelfAssessmentSource(input: SelfAssessmentSourceInput): SelfAssessmentSource {
  const { source, records, accounts, facts, yearParam, currentTaxYear } = input;
  const years = offeredTaxYears(records, currentTaxYear);
  const taxYear = resolveSelectedTaxYear(taxYearFromParam(yearParam), years, currentTaxYear);
  const inputs = estimateInputsFor({ ...facts, accounts }, records, taxYear);
  let ledger: TaxCalculationResult;
  if (inputs.status === "known") {
    ledger = calculateEstimatedTax(inputs);
  } else {
    const options = estimateOptionsFor({
      taxRegion: facts.taxRegion,
      accounts,
      isSalarySacrifice: facts.isSalarySacrifice,
    });
    // Only the source's totals are read from this ledger, and they do not depend on the region.
    const scottishRefused =
      isSupportedUkTaxYear(taxYear) &&
      scottishRatesRefusal(getUkTaxYearRules(taxYear), options.region) !== null;
    ledger = calculateUKTax(
      taxYear,
      // A legacy PAYE salary record never stands in for the saved salary (slice 6).
      records.filter((r) => !isLegacySalaryRecord(r)),
      0,
      100,
      scottishRefused ? { ...options, region: "ENGLAND_NI_WALES" } : options,
    );
  }
  const estimate = inputs.status === "known" ? ledger : undefined;
  const { income, expenses } = recordedTotalsForTaxYear(records, taxYear, source);
  const recorded = income > 0 || expenses > 0;
  const comparison: SelfAssessmentSourceComparison | null =
    source === "self-employed" && recorded
      ? {
          value: compareExpensesWithAllowance({
            source,
            taxYear,
            grossIncome: ledger.seIncomeGross,
            recordedExpenses: ledger.seExpenses,
          }),
          used: estimate ? estimate.tradingAllowanceUsed : null,
        }
      : source === "rental" && recorded
        ? {
            // The person's share of each record, from its account (owner decision 6).
            value: compareExpensesWithAllowance({
              source,
              taxYear,
              grossIncome: ledger.rentalIncomeGrossShare,
              recordedExpenses: ledger.rentalExpensesExclInterestShare,
              financeCosts: ledger.rentalMortgageInterestShare,
              ownershipSharePct: 100,
            }),
            used: estimate ? estimate.propertyAllowanceUsed : null,
          }
        : null;
  return {
    years,
    taxYear,
    estimate,
    ledger,
    missing: inputs.status === "unknown" ? inputs.missing : null,
    refusalNotice: inputs.status === "refused" ? inputs.refusal.notice : null,
    income,
    expenses,
    recordCount: selfAssessmentSourceSummary(records, source, taxYear).count,
    comparison,
    rentalShare: uniformRentalShare(accounts, records, taxYear),
    shareNotice: source === "rental" ? rentalShareNotice(accounts, records, taxYear) : null,
  };
}
