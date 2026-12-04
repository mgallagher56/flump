import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { Motion } from "./Motion";

/** The value, or a clear failure when the story expected one. */
function defined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("expected a value");
  }
  return value;
}

const meta: Meta<typeof Motion> = {
  title: "1. Foundations/Motion",
  tags: ["visual"],
  component: Motion,
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof Motion>;

export const Default: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("heading", { name: "Motion" })[0]).toBeInTheDocument();
    const toggle = defined(canvas.getAllByRole("checkbox", { name: "Reduce motion" })[0]);
    await userEvent.click(toggle);
    await expect(toggle).toBeChecked();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
