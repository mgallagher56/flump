import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { ExampleInset } from "../ExampleInset/ExampleInset";
import { ExampleCard } from "./ExampleCard";

const meta: Meta<typeof ExampleCard> = {
  title: "3. Patterns/Marketing/ExampleCard",
  component: ExampleCard,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: {
    title: "Equally",
    sub: "Dinner: £90.00",
    children: <ExampleInset>£30.00 each</ExampleInset>,
  },
};

export default meta;
type Story = StoryObj<typeof ExampleCard>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("heading", { level: 3, name: "Equally" })).toBeVisible();
  await expect(canvas.getByText("Example")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};
