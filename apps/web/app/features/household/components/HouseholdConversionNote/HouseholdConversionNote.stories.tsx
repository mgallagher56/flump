import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { HouseholdConversionNote } from "./HouseholdConversionNote";

const meta: Meta<typeof HouseholdConversionNote> = {
  title: "3. Patterns/Household/HouseholdConversionNote",
  component: HouseholdConversionNote,
  parameters: { layout: "padded" },
  args: {
    conversion: {
      currency: "GBP",
      rateDate: "2026-12-22",
      rates: [{ currency: "EUR", rate: 0.87 }],
    },
  },
};

export default meta;
type Story = StoryObj<typeof HouseholdConversionNote>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(/€1 is £0\.87, the rate for 22 Dec 2026/),
    ).toBeInTheDocument();
  },
};

export const History: Story = { args: { history: true } };

export const Dark: Story = { globals: { theme: "dark" } };
