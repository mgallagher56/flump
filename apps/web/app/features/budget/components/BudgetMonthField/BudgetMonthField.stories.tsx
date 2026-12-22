import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { BudgetMonthField } from "./BudgetMonthField";

const meta: Meta<typeof BudgetMonthField> = {
  title: "3. Patterns/Budget/BudgetMonthField",
  component: BudgetMonthField,
  args: {
    emptyLabel: "No month",
    hint: "The first month it counts, in full.",
    id: "story-month",
    label: "Starts",
    today: "2026-12",
    value: "2027-04",
    onChange: fn(),
  },
};
export default meta;

type Story = StoryObj<typeof BudgetMonthField>;

export const Chosen: Story = {};

export const Empty: Story = { args: { value: null } };

export const WithError: Story = { args: { error: "Choose a month", hint: undefined, value: null } };
