import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { HouseholdViewWait } from "./HouseholdViewWait";

const meta: Meta<typeof HouseholdViewWait> = {
  title: "3. Patterns/Household/HouseholdViewWait",
  component: HouseholdViewWait,
  parameters: { layout: "padded" },
  args: { failed: false, onRetry: fn() },
};

export default meta;
type Story = StoryObj<typeof HouseholdViewWait>;

export const Opening: Story = {};

export const OpeningDark: Story = { globals: { theme: "dark" } };

export const Failed: Story = {
  args: { failed: true },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Try again" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const FailedDark: Story = { args: { failed: true }, globals: { theme: "dark" } };
