import type { Meta, StoryObj } from "@storybook/react";
import { PlusJoin } from "./PlusJoin";

const meta: Meta<typeof PlusJoin> = {
  title: "3. Patterns/Plus/PlusJoin",
  tags: ["visual"],
  component: PlusJoin,
  parameters: { layout: "fullscreen" },
  args: { outcome: "ready", hasOwnPlus: false, linkMark: "", joining: false },
};

export default meta;
type Story = StoryObj<typeof PlusJoin>;

export const Ready: Story = {};
export const ReadyDark: Story = { globals: { theme: "dark" } };
export const HasOwnPlus: Story = { args: { hasOwnPlus: true } };
export const Unusable: Story = { args: { outcome: "unusable" } };
export const AlreadyOnAPlan: Story = { args: { outcome: "already" } };
