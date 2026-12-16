import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { ComingSoonBadge } from "./ComingSoonBadge";

const meta: Meta<typeof ComingSoonBadge> = {
  title: "3. Patterns/Marketing/ComingSoonBadge",
  tags: ["visual"],
  component: ComingSoonBadge,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof ComingSoonBadge>;

const says: Story["play"] = async ({ canvasElement }) => {
  await expect(within(canvasElement).getByText("Coming soon")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: says };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: says,
};
