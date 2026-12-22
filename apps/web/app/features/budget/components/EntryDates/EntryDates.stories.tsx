import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { EntryDates } from "./EntryDates";

const meta: Meta<typeof EntryDates> = {
  title: "3. Patterns/Budget/EntryDates",
  component: EntryDates,
  args: {
    canSetDates: true,
    entry: {
      name: "Rent",
      frequency: "monthly",
      endMonth: "2028-08",
      amountChanges: [{ month: "2027-04", amount: 950 }],
    },
    idPrefix: "story",
    month: "2026-12",
    onSave: fn(async () => true),
  },
};
export default meta;

type Story = StoryObj<typeof EntryDates>;

export const WithDates: Story = {};

export const NoDates: Story = { args: { entry: { name: "Rent", frequency: "monthly" } } };

/** The area is off: dates already saved still count, and can be removed. */
export const SwitchedOff: Story = { args: { canSetDates: false } };
