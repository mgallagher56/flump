import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { BudgetLineSwitches } from "./BudgetLineSwitches";

const meta: Meta<typeof BudgetLineSwitches> = {
  title: "3. Patterns/Household/BudgetLineSwitches",
  component: BudgetLineSwitches,
  parameters: { layout: "padded" },
  args: {
    lines: [
      {
        line: "housing",
        name: "Rent",
        category: "housing",
        joint: true,
        monthly: 600,
        currency: "GBP",
        severalCurrencies: false,
        shared: true,
      },
      {
        line: "gym",
        name: "Gym",
        category: "expenses",
        joint: false,
        monthly: 40,
        currency: "GBP",
        severalCurrencies: false,
        shared: false,
      },
      {
        line: "course",
        name: "Evening course",
        category: "bills",
        joint: false,
        monthly: null,
        currency: "GBP",
        severalCurrencies: false,
        shared: false,
      },
    ],
    onChange: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof BudgetLineSwitches>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("switch", { name: "Share Gym" }));
    await expect(args.onChange).toHaveBeenCalledWith("gym", true);
  },
};

export const DefaultDark: Story = { globals: { theme: "dark" } };

export const NoLines: Story = { args: { lines: [] } };

export const Unreadable: Story = { args: { lines: null } };
