import { buildInvoicePrintModel } from "@flump/finance-engine/invoicing";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { mixedRateInvoice, oneRateInvoice, sampleSettings } from "../../invoicePrintSamples";
import { InvoicePrintSheet } from "./InvoicePrintSheet";

const renderSheet = (
  invoice = oneRateInvoice,
  options: { showExtraDetail?: boolean } = {},
  settings: Parameters<typeof buildInvoicePrintModel>[1] = sampleSettings,
) => {
  render(<InvoicePrintSheet model={buildInvoicePrintModel(invoice, settings, options)} />);
  return screen.getByTestId("invoice-print-sheet");
};

const headers = (sheet: HTMLElement) =>
  within(sheet)
    .getAllByRole("columnheader")
    .map((th) => th.textContent);

const fact = (sheet: HTMLElement, term: string) =>
  within(sheet).getByText(term).nextElementSibling?.textContent;

describe("InvoicePrintSheet", () => {
  it("is the page's print root, named by its invoice number", () => {
    const sheet = renderSheet();
    expect(sheet.getAttribute("data-print-root")).toBe("");
    expect(sheet.getAttribute("aria-label")).toBe("Invoice INV-0001");
  });

  it("shows one shared rate once and drops the Rate column", () => {
    const sheet = renderSheet();
    expect(headers(sheet)).toEqual(["Date", "Description", "Hours", "Amount"]);
    // Every line bills £36 an hour; whole pounds print without pence.
    expect(fact(sheet, "Rate")).toBe("£36 per hour");
  });

  it("shows a Rate column and no single rate when the lines' rates differ", () => {
    const sheet = renderSheet(mixedRateInvoice);
    expect(headers(sheet)).toEqual(["Date", "Description", "Hours", "Rate", "Amount"]);
    expect(screen.queryByTestId("invoice-print-rate")).toBeNull();
    const rows = within(sheet).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.querySelectorAll("td")[3]?.textContent)).toEqual(["£36", "£39"]);
  });

  it("prints descriptions only unless extra detail is asked for", () => {
    const plain = renderSheet();
    expect(plain.textContent).not.toContain("Fixed the script loading on checkout.");
    expect(screen.queryByTestId("invoice-print-detail-e1")).toBeNull();
  });

  it("prints each line's extra detail under its description when asked", () => {
    renderSheet(oneRateInvoice, { showExtraDetail: true });
    expect(screen.getByTestId("invoice-print-detail-e1").textContent).toBe(
      "Fixed the script loading on checkout.",
    );
    expect(screen.getByTestId("invoice-print-detail-e3").textContent).toBe("Monthly updates.");
    // The line with no notes gets no detail line.
    expect(screen.queryByTestId("invoice-print-detail-e2")).toBeNull();
  });

  it("totals the hours, says what is due, and shows the payment details", () => {
    const sheet = renderSheet();
    // 1.50 + 3.25 + 0.25 = 5.00 hours.
    expect(within(sheet).getByText("Subtotal (5.00 hours)")).toBeTruthy();
    expect(fact(sheet, "Amount due")).toBe("£180");
    expect(within(sheet).getByText("Total due").nextElementSibling?.textContent).toBe("£180");
    expect(within(sheet).queryByText(/^VAT \(/)).toBeNull();
    expect(within(sheet).getByText("Payment details").nextElementSibling?.textContent).toBe(
      "Bank transfer, quoting INV-0001.",
    );
  });

  it("says paid on a paid invoice, with its paid date and VAT row", () => {
    const sheet = renderSheet(mixedRateInvoice);
    expect(fact(sheet, "Paid date")).toBe("20 Dec 2026");
    expect(fact(sheet, "Amount paid")).toBe("£136.80");
    expect(within(sheet).getByText("VAT (20%)").nextElementSibling?.textContent).toBe("£22.80");
    expect(within(sheet).getByText("Total paid")).toBeTruthy();
    expect(within(sheet).queryByText("Status")).toBeNull();
  });

  it("says draft on a draft, and leaves out the business lines it does not have", () => {
    const sheet = renderSheet(
      { ...oneRateInvoice, status: "draft", notes: null },
      {},
      { businessName: null, businessAddress: null, businessEmail: null, vatNumber: "GB000000000" },
    );
    expect(fact(sheet, "Status")).toBe("Draft");
    expect(within(sheet).getByText("Self-employed invoice")).toBeTruthy();
    expect(within(sheet).getByText("VAT number GB000000000")).toBeTruthy();
    expect(sheet.textContent).not.toContain("Payment details");
  });
});
