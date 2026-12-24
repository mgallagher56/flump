import { AI_SET_UP } from "@flump/copy/aiSetUp";
import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { SetUpStart } from "./SetUpStart";

const meta: Meta<typeof SetUpStart> = {
  title: "6. Pages/AI set-up/SetUpStart",
  tags: ["visual"],
  component: SetUpStart,
  parameters: { layout: "fullscreen" },
  args: { exit: { label: AI_SET_UP.saveAndExit, onExit: fn(), isSaving: false, error: null } },
};
export default meta;
type Story = StoryObj<typeof SetUpStart>;

export const TwoWays: Story = {};

export const TwoWaysDark: Story = { tags: ["!visual"], globals: { theme: "dark" } };
