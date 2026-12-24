import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { AreaCharts } from "./AreaCharts";

const meta: Meta<typeof AreaCharts> = {
  title: "3. Patterns/Marketing/AreaCharts",
  component: AreaCharts,
  decorators: [
    // Runs before the band draws: every card that waits for its own switch.
    (Story) => {
      Object.assign(globalThis, {
        __FLUMP_OPEN_AREAS__: ["yourYear", "budgetDates", "allowances", "retirementSpendingByAge"],
      });
      return <Story />;
    },
  ],
  parameters: { layout: "fullscreen" },
  // Leaves the next story with no list read, as it found it.
  beforeEach: () => () => {
    Object.assign(globalThis, { __FLUMP_OPEN_AREAS__: null });
  },
  args: { area: "accounts", tone: "card" },
};

export default meta;
type Story = StoryObj<typeof AreaCharts>;

const cards =
  (count: number): Story["play"] =>
  async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByRole("heading", { level: 3 })).toHaveLength(count);
  };

const dark = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
} satisfies Partial<Story>;

export const Accounts: Story = { play: cards(2) };
export const AccountsDark: Story = { ...dark, play: cards(2) };

export const Budget: Story = { args: { area: "budget" }, play: cards(2) };
export const BudgetDark: Story = { ...dark, args: { area: "budget" }, play: cards(2) };

export const Income: Story = { args: { area: "pay", tone: "canvas" }, play: cards(2) };
export const IncomeDark: Story = {
  ...dark,
  args: { area: "pay", tone: "canvas" },
  play: cards(2),
};

export const Savings: Story = { args: { area: "savings-and-pension" }, play: cards(2) };
export const SavingsDark: Story = {
  ...dark,
  args: { area: "savings-and-pension" },
  play: cards(2),
};

export const Debt: Story = { args: { area: "debt-and-borrowing" }, play: cards(2) };
export const DebtDark: Story = {
  ...dark,
  args: { area: "debt-and-borrowing" },
  play: cards(2),
};

export const ConnectAi: Story = { args: { area: "ai-connection" }, play: cards(3) };
export const ConnectAiDark: Story = {
  ...dark,
  args: { area: "ai-connection" },
  play: cards(3),
};
