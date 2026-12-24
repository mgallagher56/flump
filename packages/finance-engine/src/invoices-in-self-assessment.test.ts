import { describe, expect, it } from "vite-plus/test";
import { selectInvoicesInSelfAssessment } from "./invoices-in-self-assessment.js";
import type { TaxRecordFields } from "./tax-calculator.js";

const income = (overrides: Partial<TaxRecordFields> & { id: string }): TaxRecordFields => ({
  type: "income",
  source: "self-employed",
  category: "self_employed_income",
  name: "Income",
  amount: 1000,
  frequency: "one-off",
  date: "2026-05-01",
  endDate: null,
  notes: null,
  ...overrides,
});

const TODAY = "2026-11-21";
const invoice = { issueDate: "2025-03-20", taxRecordId: null };

const years = (date: string) =>
  selectInvoicesInSelfAssessment([income({ id: "r1", date })], [invoice], TODAY)
    .otherIncomeTaxYears;

describe("selectInvoicesInSelfAssessment", () => {
  it("names each tax year with self-employed income no invoice added, across 5 and 6 April", () => {
    expect(years("2026-04-05")).toEqual(["2025/26"]);
    expect(years("2026-04-06")).toEqual(["2026/27"]);
  });

  it("leaves out income an invoice added, and gives that record as it stands", () => {
    const position = selectInvoicesInSelfAssessment(
      [income({ id: "r1", amount: "1250.50", date: "2026-06-01" })],
      [{ issueDate: "2026-05-20", taxRecordId: "r1" }],
      TODAY,
    );
    expect(position).toEqual({
      otherIncomeTaxYears: [],
      invoiceRecords: [{ id: "r1", amount: 1250.5, date: "2026-06-01" }],
    });
  });

  it("counts a repeating record in every year it covers, from the earliest invoice to today", () => {
    const records = [income({ id: "r1", frequency: "monthly", date: "2024-06-01" })];
    expect(selectInvoicesInSelfAssessment(records, [invoice], TODAY).otherIncomeTaxYears).toEqual([
      "2024/25",
      "2025/26",
      "2026/27",
    ]);
    expect(selectInvoicesInSelfAssessment(records, [], TODAY).otherIncomeTaxYears).toEqual([
      "2026/27",
    ]);
  });

  it("ignores costs and income from anywhere but self-employment", () => {
    const records = [
      income({ id: "r1", type: "expense" }),
      income({ id: "r2", source: "rental" }),
      income({ id: "r3", source: "paye" }),
    ];
    expect(selectInvoicesInSelfAssessment(records, [invoice], TODAY).otherIncomeTaxYears).toEqual(
      [],
    );
  });
});
