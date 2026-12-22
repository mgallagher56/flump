import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { BudgetMonthField } from "./BudgetMonthField";

const meta: Meta<typeof BudgetMonthField> = {
  title: "3. Patterns/Budget/BudgetMonthField",
  component: BudgetMonthField,
  args: {
    emptyLabel: "No month",
    info: "The first month it counts, in full.",
    optional: true,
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

/** Picking a month fills in the year it next falls in. */
export const Empty: Story = {
  args: { value: null },
  play: async ({ canvasElement, args }) => {
    const [month] = within(canvasElement).getAllByLabelText("Starts, month");
    await userEvent.selectOptions(month, "March");
    await expect(args.onChange).toHaveBeenCalledWith("2027-03");
  },
};

export const WithError: Story = {
  args: { error: "Choose a month", info: undefined, optional: false, value: null },
};
