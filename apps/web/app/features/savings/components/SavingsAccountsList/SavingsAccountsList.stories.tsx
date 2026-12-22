import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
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
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getAllByRole("button", { name: "Edit Easy access saver" })[0]);
    const dialog = (await within(document.body).findAllByRole("dialog"))[0];
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    await expect(
      within(document.body).getAllByRole("alertdialog", { name: "Delete Easy access saver?" })[0],
    ).toBeDefined();
  },
};
