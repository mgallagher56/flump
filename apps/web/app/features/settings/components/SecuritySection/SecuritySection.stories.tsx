import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { SecuritySection } from "./SecuritySection";

const meta: Meta<typeof SecuritySection> = {
  title: "3. Patterns/Settings/SecuritySection",
  component: SecuritySection,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof SecuritySection>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Change password" }));
    // No backend in Storybook, so the request fails and the fixed error shows.
    await expect(await canvas.findByTestId("password-reset-error")).toBeDefined();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
