import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { AllFeaturesButton } from "./AllFeaturesButton";

const meta: Meta<typeof AllFeaturesButton> = {
  title: "3. Patterns/Navigation/AllFeaturesButton",
  component: AllFeaturesButton,
};
export default meta;
type Story = StoryObj<typeof AllFeaturesButton>;

export const Closed: Story = {};
export const ClosedDark: Story = { globals: { theme: "dark" } };

export const Opens: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "All features" }));
    const grid = await within(document.body).findByRole("dialog", { name: "All features" });
    await waitFor(() => expect(grid).toBeVisible());
  },
};
