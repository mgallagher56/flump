import { isRecordActiveInTaxYear } from "./tax-calculator.js";
import type { TaxRecordFields } from "./tax-calculator.js";
import { getUkTaxYearForDate } from "./uk-tax-year.js";

/** What Self Assessment holds that bears on marking an invoice paid, moving its date or undoing it. */
export interface InvoicesInSelfAssessment {
  /** Tax years with self-employed income that did not come from an invoice, such as "2025/26". */
  otherIncomeTaxYears: Array<string>;
  /** The records that invoices added, as they stand now. */
  invoiceRecords: Array<{ id: string; amount: number; date: string }>;
}

function taxYearsBetween(from: string, to: string): Array<string> {
  const years: Array<string> = [];
  const last = getUkTaxYearForDate(to);
  for (let start = Number(getUkTaxYearForDate(from).slice(0, 4)); ; start += 1) {
    const year = getUkTaxYearForDate(`${start}-04-06`);
    if (year > last) {
      return years;
    }
    years.push(year);
  }
}

/** Looks at every tax year an invoice could be paid in: from the earliest issue date to today. */
export function selectInvoicesInSelfAssessment(
  records: ReadonlyArray<TaxRecordFields>,
  invoices: ReadonlyArray<{ issueDate: string; taxRecordId?: string | null }>,
  today: string,
): InvoicesInSelfAssessment {
  const linkedIds = new Set(invoices.map((invoice) => invoice.taxRecordId));
  const otherIncome = records.filter(
    (record) =>
      record.type === "income" && record.source === "self-employed" && !linkedIds.has(record.id),
  );
  const earliest = invoices.reduce(
    (first, invoice) => (invoice.issueDate < first ? invoice.issueDate : first),
    today,
  );
  return {
    otherIncomeTaxYears: taxYearsBetween(earliest, today).filter((taxYear) =>
      otherIncome.some((record) => isRecordActiveInTaxYear(record, taxYear)),
    ),
    invoiceRecords: records.flatMap(({ id, amount, date }) =>
      linkedIds.has(id) ? [{ id, amount: Number(amount), date }] : [],
    ),
  };
}
