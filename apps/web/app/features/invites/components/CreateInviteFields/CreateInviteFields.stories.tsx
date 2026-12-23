import type { Meta, StoryObj } from "@storybook/react";
import { CreateInviteFields } from "./CreateInviteFields";

const meta: Meta<typeof CreateInviteFields> = {
  title: "3. Patterns/Invites/CreateInviteFields",
  tags: ["visual"],
  component: CreateInviteFields,
  parameters: { layout: "padded" },
  args: { pending: false },
};

export default meta;
type Story = StoryObj<typeof CreateInviteFields>;

export const Default: Story = {};
export const Dark: Story = { globals: { theme: "dark" } };
export const WithError: Story = { args: { error: "That did not work. Try again." } };
