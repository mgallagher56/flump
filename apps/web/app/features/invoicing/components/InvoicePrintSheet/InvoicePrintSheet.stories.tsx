import { buildInvoicePrintModel } from "@flump/finance-engine/invoicing";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { mixedRateInvoice, oneRateInvoice, sampleSettings } from "../../invoicePrintSamples";
import { InvoicePrintSheet } from "./InvoicePrintSheet";

const meta: Meta<typeof InvoicePrintSheet> = {
  title: "3. Patterns/Invoicing/InvoicePrintSheet",
  component: InvoicePrintSheet,
  args: { model: buildInvoicePrintModel(oneRateInvoice, sampleSettings) },
};

export default meta;
type Story = StoryObj<typeof InvoicePrintSheet>;

const headers = (canvasElement: HTMLElement) =>
  within(canvasElement)
    .getAllByRole("columnheader")
    .map((th) => th.textContent);

/** One rate across every line: shown once, no Rate column. */
export const Light: Story = {
  play: async ({ canvasElement }) => {
    await expect(headers(canvasElement)).toEqual(["Date", "Description", "Hours", "Amount"]);
    await expect(within(canvasElement).getByText("£36.00 per hour")).toBeInTheDocument();
  },
};

/** The paper stays white with black ink in the dark theme, as it prints. */
export const Dark: Story = {
  parameters: { themes: { themeOverride: "dark" } },
  play: Light.play,
};

/** Mixed rates get a Rate column; extra detail prints in small grey text under its line. */
export const MixedRatesWithExtraDetail: Story = {
  args: {
    model: buildInvoicePrintModel(mixedRateInvoice, sampleSettings, { showExtraDetail: true }),
  },
  play: async ({ canvasElement }) => {
    await expect(headers(canvasElement)).toEqual([
      "Date",
      "Description",
      "Hours",
      "Rate",
      "Amount",
    ]);
    await expect(
      within(canvasElement).getByText("Built and tested the endpoint."),
    ).toBeInTheDocument();
  },
};
