import type { Meta, StoryObj } from "@storybook/react";
import { WAITING_ACCESS } from "../../fixtures";
import { ViewAccessLinkShown } from "./ViewAccessLinkShown";

const meta: Meta<typeof ViewAccessLinkShown> = {
  title: "6. Pages/View-only access/ViewAccessLinkShown",
  component: ViewAccessLinkShown,
  args: { access: WAITING_ACCESS, link: "https://app.example/view/join/a-link" },
};

export default meta;
type Story = StoryObj<typeof ViewAccessLinkShown>;

export const Ready: Story = {};
export const ReadyDark: Story = { globals: { theme: "dark" } };
