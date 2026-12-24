import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent } from "storybook/test";
import { BudgetOneOffDialog } from "./BudgetOneOffDialog";

const meta: Meta<typeof BudgetOneOffDialog> = {
  title: "3. Patterns/Budget/BudgetOneOffDialog",
  component: BudgetOneOffDialog,
  args: {
    entryName: "Boiler",
    initial: { amount: 2400, dueMonth: "2027-08", fromMonth: "2027-01" },
    isIncome: false,
    today: "2026-12",
    onClose: fn(),
    onSave: fn(async () => true),
  },
};
export default meta;

type Story = StoryObj<typeof BudgetOneOffDialog>;

export const Cost: Story = {};

export const MoneyIn: Story = {
  args: {
    entryName: "Bonus",
    initial: { amount: 1500, dueMonth: "2027-03", fromMonth: null },
    isIncome: true,
  },
};

export const Problems: Story = {
  args: { entryName: "", initial: { amount: null, dueMonth: null, fromMonth: "2026-12" } },
  play: async () => {
    await userEvent.click(screen.getAllByRole("button", { name: "Save" })[0]);
    await expect(
      (await screen.findAllByText("Enter an amount more than £0."))[0],
    ).toBeInTheDocument();
  },
};
