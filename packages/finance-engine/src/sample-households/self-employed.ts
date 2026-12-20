import { calculateUKTax, getTaxYearForRecordDate } from "../tax-calculator.js";
import type { TaxRecordFields } from "../tax-calculator.js";

/**
 * The marketing site's small self-employed example, for the Pay page's "Self-employed" view
 * (owner, 20 December 2026). Sample data only, kept apart from the engine's test personas.
 *
 * Self-employed in England with no salary: GBP 30,000 of income in the year and GBP 4,000 of
 * allowable costs, so a profit of GBP 26,000. The costs are more than the GBP 1,000 trading
 * allowance, so the estimate deducts the costs. 2026/27 figures (Personal Allowance 12,570, basic
 * rate 20%, Class 4 main rate 6% from 12,570 to 50,270):
 *   Income Tax: (26,000 - 12,570) x 20% = 13,430 x 20% = 2,686.
 *   Class 4 National Insurance: 13,430 x 6% = 805.80.
 *   Estimated tax bill for the year: 2,686 + 805.80 = 3,491.80.
 */
const SAMPLE_SELF_EMPLOYED_DATE = "2026-11-15";

/** The tax year the example is for: the one holding the samples' "now", 15 November 2026. */
export const SAMPLE_SELF_EMPLOYED_TAX_YEAR = getTaxYearForRecordDate(SAMPLE_SELF_EMPLOYED_DATE);

const record = (
  id: string,
  type: "income" | "expense",
  category: string,
  name: string,
  amount: number,
): TaxRecordFields => ({
  id,
  type,
  source: "self-employed",
  category,
  name,
  amount,
  frequency: "one-off",
  date: SAMPLE_SELF_EMPLOYED_DATE,
  endDate: null,
  notes: null,
});

/** The example's records, as the Self Assessment pages store them. */
export const SAMPLE_SELF_EMPLOYED_RECORDS: ReadonlyArray<TaxRecordFields> = [
  record("sample-se-income", "income", "self_employed_income", "Income", 30_000),
  record("sample-se-costs", "expense", "office_costs", "Allowable costs", 4000),
];

export interface SampleSelfEmployedFigures {
  taxYear: string;
  income: number;
  allowableCosts: number;
  profit: number;
  incomeTax: number;
  nationalInsurance: number;
  /** Income Tax and National Insurance for the year, before any payments on account. */
  taxBill: number;
}

/**
 * The example's figures from the engine's own Self Assessment estimate (`calculateUKTax`, with no
 * PAYE salary), so the marketing page shows what the app would.
 */
export function sampleSelfEmployedFigures(): SampleSelfEmployedFigures {
  const result = calculateUKTax(
    SAMPLE_SELF_EMPLOYED_TAX_YEAR,
    [...SAMPLE_SELF_EMPLOYED_RECORDS],
    0,
    1,
  );
  return {
    taxYear: result.taxYear,
    income: result.seIncomeGross,
    allowableCosts: result.seExpenses,
    profit: result.seProfit,
    incomeTax: result.seTaxDue,
    nationalInsurance: result.seClass4NIDue,
    taxBill: result.totalTaxDue,
  };
}
