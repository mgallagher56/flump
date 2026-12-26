import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, within } from "storybook/test";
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

/** The button opens the entry's dates. */
export const NoDates: Story = {
  args: { entry: { name: "Rent", frequency: "monthly" } },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getAllByRole("button", { name: "Add dates, Rent" })[0],
    );
    await expect(await screen.findByRole("dialog", { name: "Dates for Rent" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
  },
};

export const WithPaymentDate: Story = {
  args: {
    entry: { name: "Rent", frequency: "monthly", paymentDay: 31 },
    onSaveDay: fn(async () => true),
  },
};

export const Yearly: Story = {
  args: {
    canSetBills: true,
    entry: { name: "Car insurance", frequency: "annual", dueMonths: [3, 9] },
  },
};

export const OneOff: Story = {
  args: {
    canSetBills: true,
    entry: {
      name: "Boiler",
      frequency: "annual",
      amount: 2400,
      oneOff: true,
      startMonth: "2027-01",
      endMonth: "2027-08",
    },
  },
};

/** The area is off: dates already saved still count, and can be removed. */
export const SwitchedOff: Story = { args: { canSetDates: false } };
