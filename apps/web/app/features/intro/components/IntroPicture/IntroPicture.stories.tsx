import type { Meta, StoryObj } from "@storybook/react";
import { expect, waitFor, within } from "storybook/test";
import { SECTION_SWITCH_TILE } from "../../introVisuals";
import { IntroPicture } from "./IntroPicture";

const meta: Meta<typeof IntroPicture> = {
  title: "3. Patterns/Intro/IntroPicture",
  component: IntroPicture,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof IntroPicture>;

export const ArrowNote: Story = {
  args: { area: "pay" },
  play: async ({ canvasElement }) => {
    // The note pops in after the scene delay (scaleIn from opacity 0, durations.scene), so wait
    // past it for the note to be seen.
    const note = within(canvasElement).getAllByText("After tax, NI, pension and student loan")[0];
    await waitFor(() => expect(note).toBeVisible(), { timeout: 3000 });
  },
};

export const Toast: Story = { args: { area: "accounts" } };

export const Stamps: Story = {
  args: {
    tiles: [
      SECTION_SWITCH_TILE.tax,
      SECTION_SWITCH_TILE.mortgage,
      SECTION_SWITCH_TILE.landlord,
      SECTION_SWITCH_TILE.invoicing,
    ],
  },
};

export const Dark: Story = { args: { area: "budget" }, globals: { theme: "dark" } };
