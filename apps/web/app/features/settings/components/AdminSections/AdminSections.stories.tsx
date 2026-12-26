import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { AdminSections } from "./AdminSections";

const meta: Meta<typeof AdminSections> = {
  title: "3. Patterns/Settings/AdminSections",
  component: AdminSections,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof AdminSections>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("link", { name: "Manage rollout" }),
    ).toHaveAttribute("href", "/app/features");
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
