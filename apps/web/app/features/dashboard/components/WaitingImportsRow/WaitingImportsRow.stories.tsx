import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { WaitingImportsRow } from "./WaitingImportsRow";

const meta: Meta<typeof WaitingImportsRow> = {
  title: "3. Patterns/Dashboard/WaitingImportsRow",
  component: WaitingImportsRow,
  parameters: { layout: "padded" },
  args: { waiting: 2 },
};

export default meta;
type Story = StoryObj<typeof WaitingImportsRow>;

export const Several: Story = {
  tags: ["visual"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("link", { name: "Review them" })[0]).toBeVisible();
  },
};

export const One: Story = { args: { waiting: 1 } };
