import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { SavingsAccountsList } from "./SavingsAccountsList";

const accounts = [
  {
    id: "a1",
    name: "Easy access saver",
    type: "Saving",
    balance: 12_400,
    interestRate: 4.5,
    monthlyContribution: 250,
  },
  {
    id: "a2",
    name: "Stocks and Shares ISA",
    type: "Investment",
    balance: 18_650,
    interestRate: 6.5,
    monthlyContribution: 300,
  },
] as Array<never>;

const meta: Meta<typeof SavingsAccountsList> = {
  title: "3. Patterns/Savings/SavingsAccountsList",
  component: SavingsAccountsList,
  args: { accounts },
};

export default meta;
type Story = StoryObj<typeof SavingsAccountsList>;

/** The accounts marked as a child's money, apart from the person's own. */
export const Children: Story = {
  args: {
    accounts: [
      { id: "c1", name: "Junior ISA for Sam", type: "Saving", balance: 2000 },
      { id: "c2", name: "Ali's savings", type: "Saving", balance: 850 },
    ],
    childrenTotal: 2850,
  },
};

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const links = within(canvasElement).getAllByRole("link", { name: "Easy access saver" });
    await expect(links[0]).toHaveProperty("pathname", "/app/accounts/a1");
  },
};
