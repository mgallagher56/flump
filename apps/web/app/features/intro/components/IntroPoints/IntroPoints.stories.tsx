import { TOUR_AREA_COPY } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { TOUR_AREA_VISUAL } from "../../introVisuals";
import { IntroPoints } from "./IntroPoints";

const meta: Meta<typeof IntroPoints> = {
  title: "3. Patterns/Intro/IntroPoints",
  component: IntroPoints,
  parameters: { layout: "padded" },
  args: {
    as: "h2",
    chip: { label: TOUR_AREA_COPY.debt.area, tile: TOUR_AREA_VISUAL.debt.tile },
    heading: TOUR_AREA_COPY.debt.heading,
    points: TOUR_AREA_COPY.debt.points,
  },
};
export default meta;
type Story = StoryObj<typeof IntroPoints>;

export const Page: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByRole("heading", { name: "Choose what to pay off first" })[0],
    ).toBeVisible();
  },
};

export const Dialog: Story = { args: { size: "dialog", chip: null } };

export const Dark: Story = { globals: { theme: "dark" } };
