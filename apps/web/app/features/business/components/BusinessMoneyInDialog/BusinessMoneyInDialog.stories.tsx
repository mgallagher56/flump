import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { IDLE, TODAY } from "../../business.fixtures";
import { BusinessMoneyInDialog } from "./BusinessMoneyInDialog";

const meta: Meta<typeof BusinessMoneyInDialog> = {
  title: "3. Patterns/Business/BusinessMoneyInDialog",
  component: BusinessMoneyInDialog,
  tags: ["visual"],
  args: {
    open: true,
    formKey: "a",
    state: IDLE,
    onCancel: fn(),
    onSave: fn(),
    moneyIn: "new",
    today: TODAY,
    onDelete: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof BusinessMoneyInDialog>;

export const Default: Story = {};
