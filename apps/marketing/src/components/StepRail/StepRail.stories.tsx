import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { StepRail } from "./StepRail";

const meta: Meta<typeof StepRail> = {
  title: "3. Patterns/Marketing/StepRail",
  component: StepRail,
  args: {
    steps: [
      "Add Flump as a connector.",
      "Sign in with your Flump account.",
      "Approve it in Flump.",
    ],
  },
};

export default meta;
type Story = StoryObj<typeof StepRail>;

const assertSteps: Story["play"] = async ({ canvasElement }) => {
  await expect(within(canvasElement).getAllByRole("listitem")).toHaveLength(3);
};

export const Light: Story = { globals: { theme: "light" }, play: assertSteps };
export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertSteps,
};
