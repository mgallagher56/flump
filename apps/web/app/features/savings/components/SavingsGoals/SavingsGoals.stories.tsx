import { selectSavingsGoals } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { SavingsGoals } from "./SavingsGoals";

const pounds = (value: number) => `£${value.toLocaleString("en-GB")}`;

const accounts = [
  { id: "a1", name: "Holiday pot", type: "Saving", balance: 2000, monthlyContribution: 250 },
  { id: "a2", name: "Rainy day", type: "Saving", balance: 5000, interestRate: 4.5 },
];
const records = [
  {
    id: "g1",
    accountId: "a1",
    targetAmount: 3000,
    targetDate: "2027-06-01",
    label: "Holiday in Japan",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "g2",
    accountId: "a2",
    targetAmount: 1200,
    targetDate: null,
    label: "New laptop",
    createdAt: "2026-12-02T00:00:00.000Z",
    updatedAt: "2026-12-02T00:00:00.000Z",
  },
];

const meta: Meta<typeof SavingsGoals> = {
  title: "3. Patterns/Savings/SavingsGoals",
  component: SavingsGoals,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: {
    accounts: accounts.map(({ id, name }) => ({ id, name })),
    figures: selectSavingsGoals({
      accounts,
      details: [],
      goals: records,
      today: { month: 12, year: 2026 },
    }),
    records,
    pounds,
    showAccount: true,
    status: "idle",
    onCreate: fn(),
    onUpdate: fn(),
    onRemove: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof SavingsGoals>;

export const WithGoals: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Savings £2,000 + £5,000 = £7,000; goals £3,000 + £1,200 = £4,200; £7,000 - £4,200 = £2,800.
    await expect(
      canvas.getByText("With every goal spent today, your savings would be £2,800."),
    ).toBeVisible();
  },
};

export const WithGoalsDark: Story = { ...WithGoals, globals: { theme: "dark" } };

export const NoGoals: Story = {
  args: {
    records: [],
    figures: selectSavingsGoals({
      accounts,
      details: [],
      goals: [],
      today: { month: 12, year: 2026 },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Add a goal" }));
    await expect(canvas.getByLabelText("What are you saving for?")).toBeVisible();
  },
};

export const NoGoalsDark: Story = { ...NoGoals, globals: { theme: "dark" } };
