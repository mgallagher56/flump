import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { ExampleLines } from "./ExampleLines";

const meta: Meta<typeof ExampleLines> = {
  title: "3. Patterns/Marketing/ExampleLines",
  component: ExampleLines,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: {
    rows: [
      { id: "taxi", label: "Taxi", note: "Not sent yet", value: "£30.00" },
      { id: "dinner", label: "Dinner", tag: "Joint", note: "Sent", value: "£90.00" },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof ExampleLines>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByRole("definition").map((d) => d.textContent)).toEqual([
    "£30.00",
    "£90.00",
  ]);
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};
