import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { IDLE, TODAY } from "../../business.fixtures";
import { BusinessBalanceDialog } from "./BusinessBalanceDialog";

const meta: Meta<typeof BusinessBalanceDialog> = {
  title: "3. Patterns/Business/BusinessBalanceDialog",
  component: BusinessBalanceDialog,
  tags: ["visual"],
  args: {
    open: true,
    formKey: "a",
    state: IDLE,
    onCancel: fn(),
    onSave: fn(),
    balance: null,
    today: TODAY,
  },
};

export default meta;
type Story = StoryObj<typeof BusinessBalanceDialog>;

export const Default: Story = {};

export const Update: Story = { args: { balance: { amount: 1000, date: "2026-12-01" } } };
