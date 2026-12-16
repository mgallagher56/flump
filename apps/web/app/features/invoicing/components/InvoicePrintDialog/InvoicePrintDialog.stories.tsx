import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { mixedRateInvoice, oneRateInvoice, sampleSettings } from "../../invoicePrintSamples";
import { InvoicePrintDialog } from "./InvoicePrintDialog";

const meta: Meta<typeof InvoicePrintDialog> = {
  title: "3. Patterns/Invoicing/InvoicePrintDialog",
  component: InvoicePrintDialog,
  args: {
    invoice: oneRateInvoice,
    settings: sampleSettings,
    onClose: fn(),
    onPrint: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof InvoicePrintDialog>;

const body = (canvasElement: HTMLElement) => within(canvasElement.ownerDocument.body);

/** The preview; ticking Show extra detail adds each line's detail, and Print prints. */
export const Light: Story = {
  play: async ({ args, canvasElement }) => {
    const dialog = body(canvasElement).getByRole("dialog", { name: "Print invoice INV-0001" });
    const sheet = within(dialog).getByTestId("invoice-print-sheet");
    await expect(
      within(sheet).queryByText("Fixed the script loading on checkout."),
    ).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /Show extra detail/ }));
    await expect(
      within(sheet).getByText("Fixed the script loading on checkout."),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Print / Save as PDF" }));
    await expect(args.onPrint).toHaveBeenCalledTimes(1);
  },
};

export const Dark: Story = {
  parameters: { themes: { themeOverride: "dark" } },
  play: Light.play,
};

/** Lines at different rates: a Rate column, and Close closes. */
export const MixedRates: Story = {
  args: { invoice: { ...mixedRateInvoice, invoiceNumber: "INV-0001" } },
  play: async ({ args, canvasElement }) => {
    const dialog = body(canvasElement).getByRole("dialog", { name: "Print invoice INV-0001" });
    await expect(within(dialog).getByRole("columnheader", { name: "Rate" })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByTestId("close-print-sheet-btn"));
    await expect(args.onClose).toHaveBeenCalledTimes(1);
  },
};
