import { describe, expect, it } from "vite-plus/test";
import {
  createDraftInvoiceTitle,
  defaultRateHint,
  deleteDraftTitle,
  deleteEntryLabel,
  deleteWorkLogTitle,
  dueOn,
  editEntryLabel,
  changePaidDateTitle,
  editInvoiceTitle,
  markUnpaidRecordRemoved,
  markUnpaidTitle,
  movedInSelfAssessment,
  otherSelfEmployedIncomeLine,
  ownInvoiceNumberHint,
  hoursText,
  invoiceAmountLabel,
  invoiceHoursLabel,
  invoiceNotesText,
  invoicesSectionLabel,
  invoiceTitle,
  invoiceTotalLabel,
  invoiceVatLabel,
  issuedCountCaption,
  issuedOn,
  lineAmountLabel,
  markPaidTitle,
  nextInvoiceFormatLine,
  paidInTaxYearCaption,
  paidInTaxYearLabel,
  paidOn,
  paymentTermsLabel,
  ratePerHour,
  restoreToDraftLabel,
  selectedEntriesLabel,
  printInvoiceTitle,
  previewInvoiceTitle,
  selectAllShownLabel,
  selectionFullLine,
  showAllWorkLogEntries,
  subtotalWithHours,
  taxYearOf,
  unbilledEntriesCaption,
  vatRateLabel,
  voidInvoiceTitle,
  WORK_LOG_FORM,
} from "./invoicing.js";

describe("the Work log and invoicing words", () => {
  it("the summary strip's captions", () => {
    expect(hoursText("20.00")).toBe("20.00 hrs");
    expect(unbilledEntriesCaption(2)).toBe("2 unbilled entries");
    expect(unbilledEntriesCaption(1)).toBe("1 unbilled entry");
    expect(unbilledEntriesCaption(0)).toBe("0 unbilled entries");
    expect(issuedCountCaption(1)).toBe("1 issued");
    expect(paidInTaxYearLabel("2026/27")).toBe("Paid in 2026/27");
    expect(paidInTaxYearCaption("£1,250", 1)).toBe("£1,250 before VAT across 1 paid");
    expect(invoicesSectionLabel(3)).toBe("Invoices (3)");
    expect(invoicesSectionLabel(1200)).toBe("Invoices (1,200)");
  });

  it("the work log form's lines, with a rate or amount and without", () => {
    expect(lineAmountLabel("£280")).toBe("Line amount: £280");
    expect(lineAmountLabel(null)).toBe("Line amount: Not set");
    expect(defaultRateHint("£80")).toBe("Default rate: £80 per hour.");
    expect(defaultRateHint(null)).toBe("Default rate: Not set.");
    expect(WORK_LOG_FORM.rateLabel).toBe("Hourly rate (£)");
  });

  it("the delete confirmation, with a description and without", () => {
    expect(deleteWorkLogTitle(" Design review ")).toBe("Delete Design review?");
    expect(deleteWorkLogTitle("  ")).toBe("Delete this work entry?");
  });

  it("the work log list's buttons and draft invoice lines", () => {
    expect(showAllWorkLogEntries(12)).toBe("Show all 12 work log entries");
    expect(selectAllShownLabel(12)).toBe("Select all shown (12)");
    expect(editEntryLabel("Design review")).toBe("Edit Design review");
    expect(deleteEntryLabel("Design review")).toBe("Delete Design review");
    expect(createDraftInvoiceTitle("INV-0005")).toBe("Create invoice INV-0005");
    expect(selectedEntriesLabel(2, "15.50")).toBe("2 selected (15.50 hrs)");
    expect(vatRateLabel(17.5)).toBe("VAT (17.5%)");
    expect(paymentTermsLabel(30)).toBe("Payment terms: 30 days");
    expect(selectionFullLine(1200)).toBe(
      "A draft invoice takes up to 1,200 entries. Clear one to select another.",
    );
  });

  it("an invoice card's and printed invoice's lines", () => {
    expect(printInvoiceTitle("INV-0001")).toBe("Print invoice INV-0001");
    expect(previewInvoiceTitle("INV-0001")).toBe("Preview invoice INV-0001");
    expect(invoiceTitle("INV-0001", "Albion Retail")).toBe("INV-0001: Albion Retail");
    expect(issuedOn("15 Nov 2026")).toBe("Issued 15 Nov 2026");
    expect(dueOn("15 Dec 2026")).toBe("Due 15 Dec 2026");
    expect(taxYearOf("2026/27")).toBe("Tax year 2026/27");
    expect(paidOn("20 Nov 2026")).toBe("Paid 20 Nov 2026");
    expect(ratePerHour("£36.00")).toBe("£36.00 per hour");
    expect(subtotalWithHours("15.25")).toBe("Subtotal (15.25 hours)");
    expect(invoiceHoursLabel(0)).toBe("Hours (0 items)");
    expect(invoiceHoursLabel(1)).toBe("Hours (1 item)");
    expect(invoiceHoursLabel(2)).toBe("Hours (2 items)");
    expect(invoiceVatLabel(20, "GB123456789")).toBe("VAT (20%) · GB123456789");
    expect(invoiceVatLabel(20, null)).toBe("VAT (20%)");
    expect(invoiceVatLabel(null, null)).toBe("VAT");
    expect(invoiceNotesText("BACS only")).toBe("Notes: BACS only");
  });

  it("the dialogs' titles and the settings line", () => {
    expect(editInvoiceTitle("INV-0001")).toBe("Edit draft INV-0001");
    expect(voidInvoiceTitle("INV-0001")).toBe("Void INV-0001?");
    expect(deleteDraftTitle("INV-0001")).toBe("Delete INV-0001?");
    expect(markPaidTitle("INV-0001")).toBe("Mark INV-0001 as paid?");
    expect(changePaidDateTitle("INV-0001")).toBe("Change the paid date of INV-0001");
    expect(markUnpaidTitle("INV-0001")).toBe("Mark INV-0001 as not paid?");
    expect(ownInvoiceNumberHint("INV-0005")).toBe(
      "Leave empty to use INV-0005. For a past invoice, enter the number it already has. The next number stays the same.",
    );
    expect(restoreToDraftLabel("INV-0001")).toBe("Restore INV-0001 to draft");
    expect(nextInvoiceFormatLine("INV-0005")).toBe("Next invoice will be formatted as INV-0005.");
  });

  it("what a payment change does to Self Assessment", () => {
    expect(movedInSelfAssessment("2025/26", "2026/27")).toBe(
      "Its income in Self Assessment moves from 2025/26 to 2026/27.",
    );
    expect(movedInSelfAssessment("2026/27", "2026/27")).toBe(
      "Its income stays in 2026/27 in Self Assessment.",
    );
    expect(markUnpaidRecordRemoved("£1,000", "20 Nov 2026")).toBe(
      "The £1,000 it added to Self Assessment, dated 20 Nov 2026, is removed too.",
    );
    expect(otherSelfEmployedIncomeLine("2026/27", ["2026/27"])).toContain(
      "already has other self-employed income in 2026/27",
    );
    expect(otherSelfEmployedIncomeLine("2026/27", null)).toContain("could not check");
    expect(otherSelfEmployedIncomeLine("2026/27", ["2025/26"])).toBeNull();
  });

  it.each([
    ["draft", "Amount due", "Total due"],
    ["issued", "Amount due", "Total due"],
    ["paid", "Amount paid", "Total paid"],
    ["void", "Amount", "Total"],
  ] as const)("a %s invoice's amount and total read %s and %s", (status, amount, total) => {
    expect(invoiceAmountLabel(status)).toBe(amount);
    expect(invoiceTotalLabel(status)).toBe(total);
  });
});
