import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ACME, IDLE, TODAY } from "../../business.fixtures";
import { BusinessDoneDialog } from "./BusinessDoneDialog";

const meta: Meta<typeof BusinessDoneDialog> = {
  title: "3. Patterns/Business/BusinessDoneDialog",
  component: BusinessDoneDialog,
  tags: ["visual"],
  args: {
    open: true,
    formKey: "a",
    state: IDLE,
    onCancel: fn(),
    onSave: fn(),
    date: ACME.dates[0],
    today: TODAY,
  },
};

export default meta;
type Story = StoryObj<typeof BusinessDoneDialog>;

export const Default: Story = {};

export const Refused: Story = {
  args: { state: { ...IDLE, error: "We could not save that. Try again." } },
};
