import { SPLIT_BILL, SPLIT_BILL_ENTRY } from "@flump/copy/splitBill";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";
import { SplitBillCalculator } from "./SplitBillCalculator";

const meta: Meta<typeof SplitBillCalculator> = {
  title: "5. Calculators/SplitBillCalculator",
  tags: ["visual"],
  component: SplitBillCalculator,
  parameters: { layout: "padded" },
  args: { onSaveAndContinue: fn(), persistSeed: false },
};

export default meta;
type Story = StoryObj<typeof SplitBillCalculator>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const outcome = within(canvas.getByTestId("split-bill-outcome"));
    await expect(outcome.getByText("£20.00")).toBeInTheDocument();

    const bill = canvas.getByLabelText(`${SPLIT_BILL.bill} input`);
    await userEvent.clear(bill);
    await userEvent.type(bill, "84.60");
    await userEvent.tab();
    const tip = canvas.getByLabelText(`${SPLIT_BILL.tip} input`);
    await userEvent.clear(tip);
    await userEvent.type(tip, "10");
    await userEvent.tab();
    // £84.60 and £8.46 is £93.06: £23.26 four times leaves 2p.
    await expect(await outcome.findByText("£23.26")).toBeInTheDocument();
    await expect(outcome.getByText(/2 people pay £0\.01 more/)).toBeInTheDocument();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };

/** As on a tool page: the page shows the title and description, so the calculator does not. */
export const Embedded: Story = {
  args: { embedded: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText(SPLIT_BILL_ENTRY.title)).not.toBeInTheDocument();
  },
};

export const Mobile: Story = {
  globals: { viewport: { value: "mobile1" } },
};
