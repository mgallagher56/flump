import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { PensionPaymentDialog } from "./PensionPaymentDialog";

const meta: Meta<typeof PensionPaymentDialog> = {
  title: "3. Patterns/Tax/PensionPaymentDialog",
  component: PensionPaymentDialog,
  parameters: { layout: "fullscreen" },
  args: {
    open: true,
    mode: "add",
    initial: {
      name: "Pension payment",
      source: "savings",
      type: "expense",
      category: "personal_pension",
      amount: null,
      date: "2026-04-06",
      frequency: "monthly",
      endDate: "",
      notes: "",
      receiptFilename: null,
      receiptMimeType: null,
      receiptFile: null,
      receiptCleared: false,
      accountId: null,
    },
    accounts: [{ id: "sipp", name: "My SIPP", type: "Pension" }],
    onOpenChange: fn(),
    onSave: fn(),
  },
};
export default meta;
type Story = StoryObj<typeof PensionPaymentDialog>;

export const Add: Story = {
  play: async () => {
    const dialog = within(document.body).getByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/^Amount you paid/), "80");
    await expect(
      within(dialog).getByText(
        "If this payment gets tax relief, your provider adds £20, so £100 goes into your pension.",
      ),
    ).toHaveAttribute("aria-live", "polite");
  },
};

export const Missing: Story = {
  play: async ({ args }) => {
    const dialog = within(document.body).getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add payment" }));
    // The dialog and the error fade in, so the text is there before it can be seen.
    await waitFor(() =>
      expect(within(dialog).getByText("Enter an amount above £0.")).toBeVisible(),
    );
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};
