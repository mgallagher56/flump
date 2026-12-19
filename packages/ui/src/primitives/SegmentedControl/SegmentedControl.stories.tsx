import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { SegmentedControl } from "./SegmentedControl";

const meta: Meta<typeof SegmentedControl> = {
  title: "2. Primitives/SegmentedControl",
  component: SegmentedControl,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: {
    legend: "Growth case",
    defaultValue: "middle",
    options: [
      { value: "low", label: "Lower" },
      { value: "middle", label: "Middle" },
      { value: "high", label: "Higher" },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof SegmentedControl>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const middle = canvas.getByRole("radio", { name: "Middle" });
  const higher = canvas.getByRole("radio", { name: "Higher" });
  await expect(middle).toBeChecked();
  await userEvent.tab();
  await expect(middle).toHaveFocus();
  await userEvent.keyboard("{ArrowRight}");
  await expect(higher).toHaveFocus();
  await expect(higher).toBeChecked();
  await userEvent.click(canvas.getByRole("radio", { name: "Lower" }));
  await expect(canvas.getByRole("radio", { name: "Lower" })).toBeChecked();
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = { globals: { theme: "dark" }, play };

export const LongerLabels: Story = {
  args: {
    legend: "Tax-free cash",
    defaultValue: "ufpls",
    options: [
      { value: "ufpls", label: "25% of each withdrawal" },
      { value: "lumpSum", label: "Lump sum at retirement" },
    ],
  },
};

export const HiddenLegendDisabledOption: Story = {
  args: {
    legend: "Rent in retirement",
    hideLegend: true,
    defaultValue: "continues",
    options: [
      { value: "continues", label: "Continues" },
      { value: "stops", label: "Stops", disabled: true },
    ],
  },
};
