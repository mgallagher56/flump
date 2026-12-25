import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { IDLE, PEOPLE } from "../../business.fixtures";
import { BusinessPersonDialog } from "./BusinessPersonDialog";

const meta: Meta<typeof BusinessPersonDialog> = {
  title: "3. Patterns/Business/BusinessPersonDialog",
  component: BusinessPersonDialog,
  args: {
    open: true,
    person: PEOPLE[1],
    formKey: "a",
    state: IDLE,
    onCancel: fn(),
    onDelete: fn(),
    onSave: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof BusinessPersonDialog>;

export const Edit: Story = {};
export const New: Story = { args: { person: "new" } };
