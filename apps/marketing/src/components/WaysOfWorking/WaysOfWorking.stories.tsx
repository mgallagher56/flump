import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { WaysOfWorking } from "./WaysOfWorking";

const meta: Meta<typeof WaysOfWorking> = {
  title: "3. Patterns/Marketing/WaysOfWorking",
  component: WaysOfWorking,
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof WaysOfWorking>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("heading", { name: "Work timer" })).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};
