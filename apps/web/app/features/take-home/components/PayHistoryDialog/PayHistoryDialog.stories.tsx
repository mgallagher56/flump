import { selectPayHistory } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { paid, THREE_SALARIES } from "../../payHistory.fixtures";
import { PayHistoryDialog } from "./PayHistoryDialog";

const HELD = { kind: "salary", amount: 45_000 } as const;

const meta: Meta<typeof PayHistoryDialog> = {
  title: "3. Patterns/Take-home/PayHistoryDialog",
  component: PayHistoryDialog,
  args: {
    page: selectPayHistory(THREE_SALARIES, HELD, "2026-12"),
    target: "new",
    thisMonth: "2026-12",
    ukRules: true,
    onClose: fn(),
    onRemove: fn(),
    onSave: fn(async () => undefined),
  },
};

export default meta;
type Story = StoryObj<typeof PayHistoryDialog>;

export const AddEarlierPay: Story = {};

export const AsksWhenPayNowBegan: Story = {
  args: { page: selectPayHistory([paid(null, 45_000, { current: true })], HELD, "2026-12") },
};
