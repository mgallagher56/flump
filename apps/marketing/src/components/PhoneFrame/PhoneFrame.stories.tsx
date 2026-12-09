import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { JourneySample } from "../JourneySample/JourneySample";
import { PhoneFrame } from "./PhoneFrame";

const meta: Meta<typeof PhoneFrame> = {
  title: "3. Patterns/Marketing/PhoneFrame",
  tags: ["visual"],
  component: PhoneFrame,
  parameters: { layout: "centered" },
  decorators: [
    (Story) => (
      <StillMotionProvider>
        <Story />
      </StillMotionProvider>
    ),
  ],
  args: { children: <JourneySample stop="picture" /> },
};

export default meta;
type Story = StoryObj<typeof PhoneFrame>;

const assertFrame: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Your Home page")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertFrame };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertFrame,
};
