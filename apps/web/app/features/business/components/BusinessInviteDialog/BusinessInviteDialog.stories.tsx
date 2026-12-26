import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { PEOPLE } from "../../business.fixtures";
import { BusinessInviteDialog } from "./BusinessInviteDialog";

const meta: Meta<typeof BusinessInviteDialog> = {
  title: "3. Patterns/Business/BusinessInviteDialog",
  component: BusinessInviteDialog,
  args: { open: true, person: PEOPLE[1], onClose: fn() },
};

export default meta;
type Story = StoryObj<typeof BusinessInviteDialog>;

export const NoLink: Story = {};
export const OpenLink: Story = {
  args: { person: { ...PEOPLE[1], invitedUntil: "2026-12-29T09:00:00.000Z" } },
};
