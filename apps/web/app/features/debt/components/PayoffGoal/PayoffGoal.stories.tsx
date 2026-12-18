import { PAYOFF_GOAL_MORTGAGE_NOTE, selectPayoffGoal } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { PayoffGoal } from "./PayoffGoal";

const pounds = (value: number) => `£${value.toLocaleString("en-GB")}`;
// Fixed, so the figures never move with the day the stories run.
const NOW = new Date("2026-12-15T12:00:00Z");

const goal = {
  id: "g1",
  accountId: "a1",
  targetAmount: null,
  targetDate: "2027-12-01",
  label: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

const meta: Meta<typeof PayoffGoal> = {
  title: "3. Patterns/Debt/PayoffGoal",
  component: PayoffGoal,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: {
    goal,
    // £1,200 at 0% by December 2027: £100 a month for 12 months; £50 saved is £50 short.
    outcome: selectPayoffGoal({
      debt: { id: "a1", name: "Card", balance: 1200, apr: 0, monthlyPayment: 50 },
      targetDate: goal.targetDate,
      now: NOW,
    }),
    today: { month: 12, year: 2026 },
    pounds,
    status: "idle",
    onSet: fn(),
    onChange: fn(),
    onRemove: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof PayoffGoal>;

export const WithMonth: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Paid off by December 2027")).toBeVisible();
    await expect(
      canvas.getByText("That is £50 a month more than the £50 saved as your payment."),
    ).toBeVisible();
  },
};

export const WithMonthDark: Story = { ...WithMonth, globals: { theme: "dark" } };

export const Mortgage: Story = {
  args: {
    note: PAYOFF_GOAL_MORTGAGE_NOTE,
    outcome: selectPayoffGoal({
      debt: { id: "m1", name: "Mortgage", balance: 180_000, apr: 4.5, monthlyPayment: 1100 },
      targetDate: "2045-06-01",
      now: NOW,
    }),
    goal: { ...goal, targetDate: "2045-06-01" },
  },
};

export const MortgageDark: Story = { ...Mortgage, globals: { theme: "dark" } };

export const NoMonth: Story = {
  args: { goal: null, outcome: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Set a month" }));
    await expect(canvas.getByLabelText("Month")).toBeVisible();
  },
};

export const NoMonthDark: Story = { ...NoMonth, globals: { theme: "dark" } };
