import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { PayDayFigures } from "./PayDayFigures";

const meta: Meta<typeof PayDayFigures> = {
  title: "3. Patterns/Take-home/PayDayFigures",
  component: PayDayFigures,
  tags: ["visual"],
  parameters: { layout: "padded" },
  // £27,040 a year paid weekly: £520 a week before tax, about £425 take-home.
  args: { figures: { frequency: "weekly", payDays: 52, takeHome: 425, payBeforeTax: 520 } },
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
  args: { figures: { frequency: "fortnightly", payDays: 26, takeHome: 850, payBeforeTax: 1040 } },
};

export const TypedTakeHome: Story = {
  args: { figures: { frequency: "four-weekly", payDays: 13, takeHome: 1538, payBeforeTax: null } },
};
