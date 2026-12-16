import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import ComingSoonTag from "./ComingSoonTag";

/** The tag on a place whose area is not open to the person yet (rollout flags). */
const meta: Meta<typeof ComingSoonTag> = {
  title: "3. Patterns/Structure/ComingSoonTag",
  component: ComingSoonTag,
  tags: ["autodocs", "visual"],
};

export default meta;
type Story = StoryObj<typeof ComingSoonTag>;

const says: Story["play"] = async ({ canvasElement }) => {
  await expect(within(canvasElement).getByText("Coming soon")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: says };

export const Dark: Story = { globals: { theme: "dark" }, play: says };
