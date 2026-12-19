import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { RowNameLink } from "./RowNameLink";

const meta: Meta<typeof RowNameLink> = {
  title: "3. Patterns/Navigation/RowNameLink",
  component: RowNameLink,
  args: { to: "/app/accounts/pen-1", children: "Workplace pension" },
};
export default meta;
type Story = StoryObj<typeof RowNameLink>;

export const Light: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getByRole("link", { name: "Workplace pension" });
    await expect(link).toHaveAttribute("href", "/app/accounts/pen-1");
  },
};

export const Dark: Story = { ...Light, globals: { theme: "dark" } };

export const LongName: Story = {
  args: { children: "Old workplace pension from my first job in Manchester" },
  parameters: { viewport: { defaultViewport: "mobile1" } },
};
