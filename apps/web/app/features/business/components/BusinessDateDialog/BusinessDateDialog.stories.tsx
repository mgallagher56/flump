import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ACME, IDLE } from "../../business.fixtures";
import { BusinessDateDialog } from "./BusinessDateDialog";

const meta: Meta<typeof BusinessDateDialog> = {
  title: "3. Patterns/Business/BusinessDateDialog",
  component: BusinessDateDialog,
  tags: ["visual"],
  args: {
    open: true,
    formKey: "a",
    state: IDLE,
    onCancel: fn(),
    onSave: fn(),
    date: "new",
    onDelete: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof BusinessDateDialog>;

export const Default: Story = {};

export const DoneOnce: Story = { args: { date: ACME.dates[2] } };
