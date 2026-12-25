import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { HomeItemControls } from "./HomeItemControls";

const meta: Meta<typeof HomeItemControls> = {
  title: "3. Patterns/Dashboard/HomeItemControls",
  component: HomeItemControls,
  decorators: [
    (Story) => (
      <div style={{ position: "relative", width: "20rem", height: "16rem" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    canWiden: true,
    count: 4,
    isWide: false,
    itemKey: "budget",
    name: "Budget",
    onAction: fn(),
    place: 0,
  },
};

export default meta;
type Story = StoryObj<typeof HomeItemControls>;

export const Default: Story = {};

/** A chart's width comes with Flump Plus, so without it there is no width button. */
export const ChartWithoutPlus: Story = {
  args: { canWiden: false, itemKey: "chart:pie", name: "Pie" },
};

/** The handle's menu, for a keyboard or a screen reader. The first card cannot go earlier. */
export const Moving: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Move Budget" }));
    const later = await screen.findByRole("menuitem", { name: "Move one later" });
    await waitFor(() => expect(later).toBeVisible());
  },
};
