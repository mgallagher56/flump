import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { HouseholdCurrencyNotice } from "./HouseholdCurrencyNotice";

const meta: Meta<typeof HouseholdCurrencyNotice> = {
  title: "3. Patterns/Household/HouseholdCurrencyNotice",
  component: HouseholdCurrencyNotice,
  parameters: { layout: "padded" },
  args: { reason: "noRates" },
};

export default meta;
type Story = StoryObj<typeof HouseholdCurrencyNotice>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(/Some shared accounts are in another currency/),
    ).toBeInTheDocument();
    await expect(canvas.getByRole("link", { name: "Manage your household" })).toBeInTheDocument();
  },
};

export const UkOnly: Story = { args: { reason: "ukOnly", otherName: "Sam" } };

export const Dark: Story = { globals: { theme: "dark" } };
