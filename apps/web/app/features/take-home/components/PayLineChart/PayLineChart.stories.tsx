import { selectPayHistory } from "@flump/finance-engine";
import type { SavedPayChange } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { paid, THREE_SALARIES } from "../../payHistory.fixtures";
import { PayLineChart } from "./PayLineChart";

const lineOf = (entries: Array<SavedPayChange>) => {
  const { line } = selectPayHistory(entries, entries.at(-1) ?? null, "2026-12");
  if (!line) {
    throw new Error("no line");
  }
  return line;
};

const meta: Meta<typeof PayLineChart> = {
  title: "3. Patterns/Take-home/PayLineChart",
  component: PayLineChart,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: { line: lineOf(THREE_SALARIES) },
};

export default meta;
type Story = StoryObj<typeof PayLineChart>;

export const ThreeSalaries: Story = {};

export const LessThanBefore: Story = {
  args: {
    line: lineOf([paid("2024-04", 41_000), paid("2026-09", 32_000, { current: true })]),
  },
};
