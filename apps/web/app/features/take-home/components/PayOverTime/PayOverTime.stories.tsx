import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { paid, THREE_SALARIES } from "../../payHistory.fixtures";
import { PayOverTime } from "./PayOverTime";

const meta: Meta<typeof PayOverTime> = {
  title: "3. Patterns/Take-home/PayOverTime",
  component: PayOverTime,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: {
    entries: THREE_SALARIES,
    held: { kind: "salary", amount: 45_000 },
    thisMonth: "2026-12",
    ukRules: true,
    onChanged: fn(async () => undefined),
  },
};

export default meta;
type Story = StoryObj<typeof PayOverTime>;

export const WithALine: Story = {};
export const OnePay: Story = { args: { entries: [paid(null, 45_000, { current: true })] } };
export const NotLoaded: Story = { args: { entries: null } };
