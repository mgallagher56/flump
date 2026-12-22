import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { IDLE, TODAY } from "../../business.fixtures";
import { BusinessRepayDialog } from "./BusinessRepayDialog";

const meta: Meta<typeof BusinessRepayDialog> = {
  title: "3. Patterns/Business/BusinessRepayDialog",
  component: BusinessRepayDialog,
  tags: ["visual"],
  args: {
    open: true,
    formKey: "a",
    owed: "£604.60 for 2 payments",
    today: TODAY,
    state: IDLE,
    onCancel: fn(),
    onSave: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof BusinessRepayDialog>;

export const Default: Story = {};
