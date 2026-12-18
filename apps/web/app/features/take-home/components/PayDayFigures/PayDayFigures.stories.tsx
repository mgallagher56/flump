import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { PayDayFigures } from "./PayDayFigures";

const meta: Meta<typeof PayDayFigures> = {
  title: "3. Patterns/Take-home/PayDayFigures",
  component: PayDayFigures,
  tags: ["visual"],
  parameters: { layout: "padded" },
  // Paid weekly with about £22,100 a year take-home: £425 a week.
  args: { figures: { frequency: "weekly", payDays: 52, takeHome: 425 } },
};

export default meta;
type Story = StoryObj<typeof PayDayFigures>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Weekly: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText(/about £425 take-home a week/)[0]).toBeDefined();
  },
};

export const Fortnightly: Story = {
  args: { figures: { frequency: "fortnightly", payDays: 26, takeHome: 850 } },
};

export const FourWeekly: Story = {
  args: { figures: { frequency: "four-weekly", payDays: 13, takeHome: 1538 } },
};
