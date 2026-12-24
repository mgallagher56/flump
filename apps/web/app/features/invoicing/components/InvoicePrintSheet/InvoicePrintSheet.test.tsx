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
    // Every line bills £36 an hour; an invoice prints whole pounds with pence.
    expect(fact(sheet, "Rate")).toBe("£36.00 per hour");
  });

  it("shows a Rate column and no single rate when the lines' rates differ", () => {
    const sheet = renderSheet(mixedRateInvoice);
    expect(headers(sheet)).toEqual(["Date", "Description", "Hours", "Rate", "Amount"]);
    expect(screen.queryByTestId("invoice-print-rate")).toBeNull();
    const rows = within(sheet).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.querySelectorAll("td")[3]?.textContent)).toEqual([
      "£36.00",
      "£39.00",
    ]);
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
    expect(fact(sheet, "Amount due")).toBe("£180.00");
    expect(within(sheet).getByText("Total due").nextElementSibling?.textContent).toBe("£180.00");
    expect(within(sheet).queryByText(/^VAT \(/)).toBeNull();
    expect(within(sheet).getByText("Payment details").nextElementSibling?.textContent).toBe(
      "Pay by bank transfer and quote INV-0001.",
    );
  });

  it("prints every line amount and the subtotal with pence, whole pounds included", () => {
    const sheet = renderSheet();
    const rows = within(sheet).getAllByRole("row").slice(1);
    // 1.50 h, 3.25 h and 0.25 h at £36: £54, £117 and £9.
    expect(rows.map((row) => row.querySelectorAll("td")[3]?.textContent)).toEqual([
      "£54.00",
      "£117.00",
      "£9.00",
    ]);
    expect(within(sheet).getByText("Subtotal (5.00 hours)").nextElementSibling?.textContent).toBe(
      "£180.00",
    );
  });

  it("pairs each total's label with its amount in a description list", () => {
    const totals = within(renderSheet(mixedRateInvoice)).getByTestId("invoice-print-totals");
    expect(totals.tagName).toBe("DL");
    expect(
      within(totals)
        .getAllByRole("term")
        .map((dt) => dt.textContent),
    ).toEqual(["Subtotal (3.00 hours)", "VAT (20%)", "Total paid"]);
    // £114 subtotal, 20% VAT £22.80, total £136.80.
    expect(
      within(totals)
        .getAllByRole("definition")
        .map((dd) => dd.textContent),
    ).toEqual(["£114.00", "£22.80", "£136.80"]);
  });

  it("keeps the line breaks in a description and its extra detail", () => {
    const lines = {
      ...oneRateInvoice,
      entries: oneRateInvoice.entries.map((line) =>
        line.id === "e1"
          ? { ...line, description: "Checkout fix\nPayment step", notes: "Script\nStyles" }
          : line,
      ),
    };
    const sheet = renderSheet(lines, { showExtraDetail: true });
    const description = within(sheet).getByText(/^Checkout fix/);
    expect(description.textContent).toBe("Checkout fix\nPayment step");
    expect(description.className).toContain("white-space_pre-line");
    const detail = screen.getByTestId("invoice-print-detail-e1");
    expect(detail.textContent).toBe("Script\nStyles");
    expect(detail.className).toContain("white-space_pre-line");
  });

  it("says paid on a paid invoice, with its paid date and VAT row", () => {
    const sheet = renderSheet(mixedRateInvoice);
    expect(fact(sheet, "Paid date")).toBe("20 Dec 2026");
    expect(fact(sheet, "Amount paid")).toBe("£136.80");
    expect(within(sheet).getByText("VAT (20%)").nextElementSibling?.textContent).toBe("£22.80");
    expect(within(sheet).getByText("Total paid")).toBeTruthy();
    expect(within(sheet).queryByText("Status")).toBeNull();
  });

  it("a void invoice asks for no payment: neither due nor paid, and no payment details", () => {
    const sheet = renderSheet({ ...oneRateInvoice, status: "void" });
    expect(fact(sheet, "Status")).toBe("Void");
    expect(
      within(sheet).getByText("Amount", { selector: "dt" }).nextElementSibling?.textContent,
    ).toBe("£180.00");
    expect(within(sheet).getByText("Total").nextElementSibling?.textContent).toBe("£180.00");
    expect(sheet.textContent).not.toMatch(/(Amount|Total) due|Payment details|Bank transfer/);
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
