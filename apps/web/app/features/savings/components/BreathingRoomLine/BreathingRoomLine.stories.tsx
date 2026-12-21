import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { BreathingRoomLine } from "./BreathingRoomLine";

const meta: Meta<typeof BreathingRoomLine> = {
  title: "3. Patterns/Savings/BreathingRoomLine",
  component: BreathingRoomLine,
  parameters: { layout: "padded" },
  args: { months: 33 },
};

export default meta;
type Story = StoryObj<typeof BreathingRoomLine>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("about 2 years 9 months")).toBeDefined();
  await expect(canvas.getByRole("link", { name: "See how long your money lasts" })).toHaveAttribute(
    "href",
    "/app/budget#breathing-room",
  );
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = { globals: { theme: "dark" }, play };
