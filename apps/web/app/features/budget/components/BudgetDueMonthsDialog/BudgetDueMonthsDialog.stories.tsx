import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent } from "storybook/test";
import { BudgetDueMonthsDialog } from "./BudgetDueMonthsDialog";

const meta: Meta<typeof BudgetDueMonthsDialog> = {
  title: "3. Patterns/Budget/BudgetDueMonthsDialog",
  component: BudgetDueMonthsDialog,
  args: {
    entryName: "Car insurance",
    initial: [3, 9],
    onClose: fn(),
    onSave: fn(async () => true),
  },
};
export default meta;

type Story = StoryObj<typeof BudgetDueMonthsDialog>;

export const TwoMonths: Story = {};

export const NoMonths: Story = {
  args: { entryName: "", initial: [] },
  play: async () => {
    const [march] = screen.getAllByRole("button", { name: "March" });
    await userEvent.click(march);
    await expect(march).toHaveAttribute("aria-pressed", "true");
  },
};
