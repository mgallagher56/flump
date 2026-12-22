import { NO_BUDGET_DATES } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent } from "storybook/test";
import { BudgetDatesDialog } from "./BudgetDatesDialog";

const meta: Meta<typeof BudgetDatesDialog> = {
  title: "3. Patterns/Budget/BudgetDatesDialog",
  component: BudgetDatesDialog,
  args: {
    allowChanges: true,
    entryName: "Nursery",
    initial: {
      startMonth: "2027-01",
      endMonth: "2028-08",
      amountChanges: [{ month: "2027-09", amount: 650 }],
    },
    today: "2026-12",
    onClose: fn(),
    onSave: fn(async () => true),
  },
};
export default meta;

type Story = StoryObj<typeof BudgetDatesDialog>;

export const WithDates: Story = {};

export const Empty: Story = { args: { initial: NO_BUDGET_DATES } };

/** Take-home pay, rent, savings and debt lines read their amount from a saved detail. */
export const LinkedLine: Story = {
  args: { allowChanges: false, entryName: "Rent", initial: NO_BUDGET_DATES },
};

export const Problems: Story = {
  args: { initial: { startMonth: "2027-06", endMonth: "2027-05", amountChanges: [] } },
  play: async () => {
    await userEvent.click(screen.getAllByRole("button", { name: "Save dates" })[0]);
    await expect(
      (await screen.findAllByText("The last month must be the first month or later."))[0],
    ).toBeInTheDocument();
  },
};
