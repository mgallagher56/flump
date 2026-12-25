import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { PensionPaymentsPanel } from "./PensionPaymentsPanel";
import { pensionYear } from "./PensionPaymentsPanel.fixtures";

const meta: Meta<typeof PensionPaymentsPanel> = {
  title: "3. Patterns/Tax/PensionPaymentsPanel",
  component: PensionPaymentsPanel,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: { payments: pensionYear(61_000, 8000), onAdd: fn() },
};
export default meta;
type Story = StoryObj<typeof PensionPaymentsPanel>;

export const HigherRate: Story = {};

/** All of the income is in the basic rate band, so the top-up is all the relief there is. */
export const BasicRate: Story = { args: { payments: pensionYear(31_000, 2400) } };

/** Paid in more than the year's earnings: the estimate counts only part. */
export const OverTheLimit: Story = { args: { payments: pensionYear(21_000, 24_000) } };

/** The allowance comes back, and the payments pass the standard annual allowance. */
export const HighIncome: Story = { args: { payments: pensionYear(131_000, 60_000) } };

export const NoEstimate: Story = {
  args: { payments: { ...pensionYear(61_000, 8000), note: null } },
};
