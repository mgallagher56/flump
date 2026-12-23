import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { HouseholdViewSwitch } from "./HouseholdViewSwitch";

const meta: Meta<typeof HouseholdViewSwitch> = {
  title: "3. Patterns/Household/HouseholdViewSwitch",
  component: HouseholdViewSwitch,
  parameters: { layout: "padded" },
  args: {
    value: "me",
    onChange: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof HouseholdViewSwitch>;

export const MeSelected: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const householdTab = canvas.getByRole("tab", { name: "Household" });
    // Both tabs are really in view: a parent that sizes the tabs by content draws them 0px wide.
    const track = canvas.getByTestId("household-view-switch").querySelector("[data-tabs-scroller]");
    await expect(track?.clientWidth ?? 0).toBeGreaterThanOrEqual(
      canvas.getByRole("tablist").getBoundingClientRect().width,
    );
    await userEvent.click(householdTab);
    await expect(args.onChange).toHaveBeenCalledWith("household");
  },
};

export const MeSelectedDark: Story = { globals: { theme: "dark" } };

export const HouseholdSelected: Story = {
  args: { value: "household" },
};

export const HouseholdSelectedDark: Story = {
  ...HouseholdSelected,
  globals: { theme: "dark" },
};
