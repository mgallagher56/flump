import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { UnverifiedEstimateBadge } from "./UnverifiedEstimateBadge";

/** The Storybook preview renders every story side by side in light and dark. */
const meta: Meta<typeof UnverifiedEstimateBadge> = {
  title: "3. Patterns/Tax/UnverifiedEstimateBadge",
  component: UnverifiedEstimateBadge,
  tags: ["autodocs"],
  args: { id: "story-unverified" },
};

export default meta;
type Story = StoryObj<typeof UnverifiedEstimateBadge>;

export const Light: Story = { globals: { theme: "light" } };

export const Dark: Story = { globals: { theme: "dark" } };

/** The popover open on the fixed sentence. */
export const Open: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Unverified estimate" }));
    await expect(
      within(canvasElement.ownerDocument.body).getByText(/These tax figures have not yet/),
    ).toBeTruthy();
  },
};
