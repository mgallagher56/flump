import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { oneRateInvoice, sampleSettings } from "../../invoicePrintSamples";
import { InvoicePrintDialog } from "./InvoicePrintDialog";

function renderDialog(invoice = oneRateInvoice) {
  const onClose = vi.fn();
  const onPrint = vi.fn();
  const view = render(
    <InvoicePrintDialog
      invoice={invoice}
      settings={sampleSettings}
      onClose={onClose}
      onPrint={onPrint}
    />,
  );
  const dialog = screen.getByRole("dialog", { name: "Print invoice INV-0001" });
  return { dialog, onClose, onPrint, view };
}

describe("InvoicePrintDialog", () => {
  it("shows the invoice as it prints, without the extra detail at first", () => {
    const { dialog } = renderDialog();
    expect(within(dialog).getByTestId("invoice-print-sheet")).toBeTruthy();
    const tick = within(dialog).getByRole<HTMLInputElement>("checkbox", {
      name: /Show extra detail/,
    });
    expect(tick.checked).toBe(false);
    expect(screen.queryByTestId("invoice-print-detail-e1")).toBeNull();
  });

  it("adds each line's extra detail when ticked, and takes it off when unticked", () => {
    const { dialog } = renderDialog();
    const tick = within(dialog).getByRole("checkbox", { name: /Show extra detail/ });
    fireEvent.click(tick);
    expect(screen.getByTestId("invoice-print-detail-e1").textContent).toBe(
      "Fixed the script loading on checkout.",
    );
    fireEvent.click(tick);
    expect(screen.queryByTestId("invoice-print-detail-e1")).toBeNull();
  });

  it("says so, and cannot be ticked, when no entry has extra detail", () => {
    renderDialog({
      ...oneRateInvoice,
      entries: oneRateInvoice.entries.map((entry) => ({ ...entry, notes: null })),
    });
    expect(screen.getByText("None of the entries on this invoice has extra detail.")).toBeTruthy();
    const tick = screen.getByRole<HTMLInputElement>("checkbox", { name: /Show extra detail/ });
    expect(tick.disabled).toBe(true);
  });

  it("can be ticked when an entry has extra detail", () => {
    renderDialog();
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", { name: /Show extra detail/ }).disabled,
    ).toBe(false);
  });

  it("starts unticked again when the page closes it without Close", () => {
    const { dialog, view } = renderDialog();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Show extra detail/ }));
    // The page sets the invoice to none (as after printing or a route change), then reopens it.
    view.rerender(
      <InvoicePrintDialog invoice={null} settings={sampleSettings} onClose={vi.fn()} />,
    );
    view.rerender(
      <InvoicePrintDialog invoice={oneRateInvoice} settings={sampleSettings} onClose={vi.fn()} />,
    );
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", { name: /Show extra detail/ }).checked,
    ).toBe(false);
    expect(screen.queryByTestId("invoice-print-detail-e1")).toBeNull();
  });

  it("prints only from its own button, and closes from Close", () => {
    const { dialog, onClose, onPrint } = renderDialog();
    expect(onPrint).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Print / Save as PDF" }));
    expect(onPrint).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByTestId("close-print-sheet-btn"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("starts unticked again the next time it opens", () => {
    const { dialog, view } = renderDialog();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Show extra detail/ }));
    fireEvent.click(within(dialog).getByTestId("close-print-sheet-btn"));
    view.rerender(
      <InvoicePrintDialog invoice={null} settings={sampleSettings} onClose={vi.fn()} />,
    );
    view.rerender(
      <InvoicePrintDialog invoice={oneRateInvoice} settings={sampleSettings} onClose={vi.fn()} />,
    );
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", { name: /Show extra detail/ }).checked,
    ).toBe(false);
  });

  it("opens another invoice unticked", () => {
    const { dialog, view } = renderDialog();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Show extra detail/ }));
    view.rerender(
      <InvoicePrintDialog
        invoice={{ ...oneRateInvoice, id: "inv-other", invoiceNumber: "INV-0009" }}
        settings={sampleSettings}
        onClose={vi.fn()}
      />,
    );
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", { name: /Show extra detail/ }).checked,
    ).toBe(false);
  });

  it("is closed with no invoice", () => {
    render(<InvoicePrintDialog invoice={null} settings={sampleSettings} onClose={vi.fn()} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
