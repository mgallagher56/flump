import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { StoreBadgeList } from "./StoreBadgeList";

const meta: Meta<typeof StoreBadgeList> = {
  title: "3. Patterns/StoreBadgeList",
  component: StoreBadgeList,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof StoreBadgeList>;

/** Pictures that say "coming soon", and nothing to press. */
const assertBadges: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("img", { name: "App Store, coming soon" })).toBeVisible();
  await expect(canvas.getByRole("img", { name: "Google Play, coming soon" })).toBeVisible();
  await expect(canvas.queryByRole("link")).toBeNull();
};

export const Full: Story = { play: assertBadges };

export const Compact: Story = { args: { size: "compact" }, play: assertBadges };
