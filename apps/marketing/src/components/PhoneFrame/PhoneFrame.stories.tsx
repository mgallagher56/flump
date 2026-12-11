import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { PhoneFrame } from "./PhoneFrame";

const meta: Meta<typeof PhoneFrame> = {
  title: "3. Patterns/Marketing/PhoneFrame",
  tags: ["visual"],
  component: PhoneFrame,
  parameters: { layout: "centered" },
  // An empty screen: AppPhone's own story shows the frame with the app's captures in it.
  args: { children: <p>Screen</p> },
};

export default meta;
type Story = StoryObj<typeof PhoneFrame>;

const assertFrame: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Screen")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertFrame };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertFrame,
};
