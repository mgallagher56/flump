import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { AccountFacts } from "./AccountFacts";

const meta: Meta<typeof AccountFacts> = {
  title: "3. Patterns/Accounts/AccountFacts",
  component: AccountFacts,
  args: {
    account: { type: "Saving", name: "Rainy day", interestRate: 4.25, monthlyContribution: 200 },
  },
};

export default meta;
type Story = StoryObj<typeof AccountFacts>;

export const Savings: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("4.25%")).toBeVisible();
  },
};

/** A joint mortgage, with nothing saved for its rate. */
export const JointMortgage: Story = {
  args: {
    account: {
      type: "Mortgage",
      name: "Home loan",
      monthlyContribution: 1450,
      ownership: "joint",
      sharePercent: 50,
    },
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
