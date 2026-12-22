import type { DebtItem } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { DebtAccountsList } from "./DebtAccountsList";

const debts: Array<DebtItem> = [
  {
    id: "d1",
    name: "Everyday credit card",
    type: "credit_card",
    balance: 3000,
    apr: 22.9,
    minimumPayment: 90,
  },
  {
    id: "d2",
    name: "Car loan",
    type: "loan",
    balance: 4500,
    apr: 0,
    aprKnown: false,
    minimumPayment: 120,
    minimumPaymentEstimated: true,
  },
];

const meta: Meta<typeof DebtAccountsList> = {
  title: "3. Patterns/Debt/DebtAccountsList",
  component: DebtAccountsList,
  parameters: { layout: "padded" },
  args: { debts },
};

export default meta;
type Story = StoryObj<typeof DebtAccountsList>;

// The Storybook decorator renders light and dark side by side, so queries use the "all" variants.
/** Shows "Rate not added"; the row opens the debt, where the rate is added. */
export const WithUnknownApr: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryAllByText("Not set").length).toBe(0);
    await expect(canvas.getAllByText(/Rate not added/).length).toBeGreaterThan(0);
    await expect(canvas.queryAllByRole("button").length).toBe(0);
  },
};

export const Empty: Story = {
  args: { debts: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("No debts added").length).toBeGreaterThan(0);
  },
};

/** An overdrawn current account listed after the debts: its row opens the account. */
export const WithOverdrawnCurrentAccount: Story = {
  args: {
    overdrawnAccounts: [{ id: "c1", name: "Everyday current account", overdrawn: 240, limit: 500 }],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText(/Overdraft limit £500/).length).toBeGreaterThan(0);
    await expect(
      canvas.getAllByRole("link", { name: "Everyday current account" }).length,
    ).toBeGreaterThan(0);
  },
};
