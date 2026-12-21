import { getTaxYearForRecordDate } from "../tax-calculator.js";
import type { TaxRecordFields } from "../tax-calculator.js";
import { calculateEstimatedTax, estimateInputsFor } from "../tax-estimate-inputs.js";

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
 *
 * With the Pay page's payslip as well (the "Both" view: one person with both incomes), a GBP 35,000
 * salary with a 5% net-pay pension (GBP 1,750), the pension is logged as the app's "Pension
 * contributions" record. The pension lowers the pay Income Tax is on to 33,250 but not the pay
 * Class 1 is on (35,000), and the salary uses the Personal Allowance and the basic rate band first:
 *   Basic rate band left: 37,700 - (33,250 - 12,570) = 37,700 - 20,680 = 17,020.
 *   Income Tax on the profit: 17,020 x 20% + (26,000 - 17,020) x 40% = 3,404 + 3,592 = 6,996.
 *   Class 4 before the annual maximum: 805.80 as above. The annual maximum for Class 1 and Class 4
 *   together caps it: Class 1 at 8% on (35,000 - 12,570) = 1,794.40; 37,700 x 6% = 2,262;
 *   2,262 - 1,794.40 = 467.60 at 6%, which covers 467.60 / 6% = 7,793.33 of profit; the other
 *   13,430 - 7,793.33 = 5,636.67 at 2% = 112.73; so Class 4 is 467.60 + 112.73 = 580.33.
 *   Self Assessment bill (tax on the salary is paid through PAYE): 6,996 + 580.33 = 7,576.33.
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

/** A year's net-pay pension from the salary, as the app's "Pension contributions" record. */
const pensionRecord = (amount: number): TaxRecordFields => ({
  ...record("sample-se-pension", "expense", "paye_pension", "Pension contributions", amount),
  source: "paye",
});

export interface SampleSelfEmployedFigures {
  taxYear: string;
  /** The salary from an employer counted beside the self-employment, taxed through PAYE. */
  payeSalary: number;
  income: number;
  allowableCosts: number;
  profit: number;
  /** Income Tax on the self-employed profit, on top of any salary. */
  incomeTax: number;
  /** Class 4 National Insurance on the profit, after the annual maximum. */
  nationalInsurance: number;
  /** The Self Assessment bill for the year, before any payments on account: tax not paid through PAYE. */
  taxBill: number;
}

/**
 * The example's figures from the engine's own Self Assessment estimate, as the app's Self
 * Assessment page works it out (`estimateInputsFor`, then `calculateEstimatedTax`, the bill being
 * `netAdditionalTaxToPay`), so the marketing page shows what the app would. With no salary the
 * person is self-employed only; with a salary they are an employee who is also self-employed, and
 * the salary is counted first. A net-pay pension from that salary is logged as the app's "Pension
 * contributions" record, as someone with that payslip would log it.
 */
export function sampleSelfEmployedFigures(
  payeSalary = 0,
  netPayPension = 0,
): SampleSelfEmployedFigures {
  const facts =
    payeSalary > 0
      ? { employmentType: "employed", annualSalary: payeSalary }
      : { employmentType: "self-employed", annualSalary: 0 };
  const records =
    payeSalary > 0 && netPayPension > 0
      ? [...SAMPLE_SELF_EMPLOYED_RECORDS, pensionRecord(netPayPension)]
      : SAMPLE_SELF_EMPLOYED_RECORDS;
  const inputs = estimateInputsFor(facts, records, SAMPLE_SELF_EMPLOYED_TAX_YEAR);
  if (inputs.status !== "known") {
    throw new Error(`The self-employed sample has no estimate (${inputs.status}).`);
  }
  const result = calculateEstimatedTax(inputs);
  return {
    taxYear: result.taxYear,
    payeSalary: inputs.payeSalary,
    income: result.seIncomeGross,
    allowableCosts: result.seExpenses,
    profit: result.seProfit,
    incomeTax: result.seTaxDue,
    nationalInsurance: result.seClass4NIDue,
    taxBill: result.netAdditionalTaxToPay,
  };
}
