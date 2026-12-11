import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { StoreBadges } from "./StoreBadges";

const meta: Meta<typeof StoreBadges> = {
  title: "3. Patterns/Marketing/StoreBadges",
  tags: ["visual"],
  component: StoreBadges,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof StoreBadges>;

const assertBadges: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("list", { name: "App stores" })).toBeVisible();
  await expect(canvas.getByRole("img", { name: "App Store, coming soon" })).toBeVisible();
  await expect(canvas.getByRole("img", { name: "Google Play, coming soon" })).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Join the waitlist" })).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertBadges };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertBadges,
};
