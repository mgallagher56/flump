import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { MonthBlocks } from "./MonthBlocks";

const meta: Meta<typeof MonthBlocks> = {
  title: "3. Patterns/Marketing/MonthBlocks",
  component: MonthBlocks,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px", color: "text.primary" })}>
        <Story />
      </div>
    ),
  ],
  args: { months: 3 },
};

export default meta;
type Story = StoryObj<typeof MonthBlocks>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("3 months")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};
