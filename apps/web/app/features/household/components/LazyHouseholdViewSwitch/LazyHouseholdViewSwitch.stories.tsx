import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, within } from "storybook/test";
import { LazyHouseholdViewSwitch } from "./LazyHouseholdViewSwitch";

const meta: Meta<typeof LazyHouseholdViewSwitch> = {
  title: "3. Patterns/Household/LazyHouseholdViewSwitch",
  component: LazyHouseholdViewSwitch,
  parameters: { layout: "padded" },
  args: { value: "me", onChange: fn() },
};

export default meta;
type Story = StoryObj<typeof LazyHouseholdViewSwitch>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const tab = await within(canvasElement).findByRole("tab", { name: "Household" });
    await expect(tab).toBeVisible();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
