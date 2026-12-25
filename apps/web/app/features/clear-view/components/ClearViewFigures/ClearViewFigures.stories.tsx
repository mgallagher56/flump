import type { Meta, StoryObj } from "@storybook/react";
import { ClearViewFigures } from "./ClearViewFigures";

const meta: Meta<typeof ClearViewFigures> = {
  title: "6. Pages/Home/ClearViewFigures",
  component: ClearViewFigures,
  args: {
    figures: [
      {
        key: "netWorth",
        label: "Net worth",
        value: "£48,600",
        isAmount: true,
        hint: "What you own minus what you owe.",
      },
      {
        key: "month",
        label: "Left over each month",
        value: "Not set",
        isAmount: false,
        hint: "Money in minus money out.",
      },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof ClearViewFigures>;

export const OneNotSet: Story = {};
export const OneNotSetDark: Story = { globals: { theme: "dark" } };
