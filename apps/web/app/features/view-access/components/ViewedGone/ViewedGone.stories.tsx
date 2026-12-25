import type { Meta, StoryObj } from "@storybook/react";
import { ViewedGone } from "./ViewedGone";

const meta: Meta<typeof ViewedGone> = {
  title: "6. Pages/View-only access/ViewedGone",
  tags: ["visual"],
  component: ViewedGone,
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof ViewedGone>;

export const Gone: Story = {};
export const GoneDark: Story = { globals: { theme: "dark" } };
