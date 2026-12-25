import { calculateUKTax, pensionPaymentsSummary } from "@flump/finance-engine";
import type { PensionPaymentsSummary, TaxRecordFields } from "@flump/finance-engine";

const record = (
  id: string,
  source: TaxRecordFields["source"],
  type: TaxRecordFields["type"],
  category: string,
  amount: number,
): TaxRecordFields => ({
  id,
  name: id,
  source,
  type,
  category,
  amount,
  frequency: "one-off",
  date: "2026-06-01",
  endDate: null,
  notes: null,
});

/** A year of self-employed income with one payment into a SIPP, worked out by the engine. */
export const pensionYear = (income: number, paid: number): PensionPaymentsSummary => {
  const records = [
    record("work", "self-employed", "income", "self_employed_income", income),
    record("sipp", "savings", "expense", "personal_pension", paid),
  ];
  const summary = pensionPaymentsSummary(
    records,
    "2026/27",
    calculateUKTax("2026/27", records, 0, 100),
  );
  if (!summary) {
    throw new Error("the year has a pension payment");
  }
  return summary;
};
