import type { Meta, StoryObj } from "@storybook/react";
import { SECTION_SWITCH_TILE } from "../../introVisuals";
import { IntroStamps } from "./IntroStamps";

const meta: Meta<typeof IntroStamps> = {
  title: "3. Patterns/Intro/IntroStamps",
  component: IntroStamps,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof IntroStamps>;

export const Four: Story = {
  args: {
    tiles: [
      SECTION_SWITCH_TILE.tax,
      SECTION_SWITCH_TILE.mortgage,
      SECTION_SWITCH_TILE.landlord,
      SECTION_SWITCH_TILE.invoicing,
    ],
  },
};
