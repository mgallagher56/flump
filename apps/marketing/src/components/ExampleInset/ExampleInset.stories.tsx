import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { ExampleInset } from "./ExampleInset";

const meta: Meta<typeof ExampleInset> = {
  title: "3. Patterns/Marketing/ExampleInset",
  component: ExampleInset,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: { children: "One way to settle up" },
};

export default meta;
type Story = StoryObj<typeof ExampleInset>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("One way to settle up")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};
