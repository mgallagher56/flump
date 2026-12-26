import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { HelpText } from "./HelpText";

const meta: Meta<typeof HelpText> = {
  title: "3. Patterns/Marketing/HelpText",
  component: HelpText,
  parameters: { layout: "padded" },
  args: { text: "Open **Budget** and select **Edit budget**." },
  render: (args) => (
    <p>
      <HelpText {...args} />
    </p>
  ),
};

export default meta;
type Story = StoryObj<typeof HelpText>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Edit budget").tagName).toBe("STRONG");
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};
