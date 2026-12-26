import type { Meta, StoryObj } from "@storybook/react";
import { BudgetPayments } from "./BudgetPayments";
import { budgetPaymentRows } from "./budgetPayments.fixtures";

const meta: Meta<typeof BudgetPayments> = {
  title: "3. Patterns/Budget/BudgetPayments",
  component: BudgetPayments,
  parameters: { layout: "padded" },
  args: { month: "2027-02", rows: budgetPaymentRows() },
};
export default meta;

type Story = StoryObj<typeof BudgetPayments>;

export const Payments: Story = {};

export const EveryCostDated: Story = { args: { rows: budgetPaymentRows().slice(0, 3) } };
