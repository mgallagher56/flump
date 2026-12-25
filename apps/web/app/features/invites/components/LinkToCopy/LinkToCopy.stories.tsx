import type { Meta, StoryObj } from "@storybook/react";
import { LinkToCopy } from "./LinkToCopy";

const meta: Meta<typeof LinkToCopy> = {
  title: "3. Patterns/Invites/LinkToCopy",
  component: LinkToCopy,
  args: { label: "Link to send", link: "https://app.example/view/join/a-link" },
};

export default meta;
type Story = StoryObj<typeof LinkToCopy>;

export const Ready: Story = {};
export const ReadyDark: Story = { globals: { theme: "dark" } };
