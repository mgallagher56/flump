import type { Meta, StoryObj } from "@storybook/react";
import { EyeOff, ListChecks, SlidersHorizontal } from "lucide-react";
import { expect, within } from "storybook/test";
import { StampList } from "./StampList";

const meta: Meta<typeof StampList> = {
  title: "3. Patterns/Marketing/StampList",
  component: StampList,
  args: {
    "aria-label": "What you control",
    items: [
      { id: "choose", icon: SlidersHorizontal, text: "You choose what AI can use." },
      { id: "hidden", icon: EyeOff, text: "Names stay hidden unless you turn them on." },
      { id: "check", icon: ListChecks, text: "Nothing is saved until you check it." },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof StampList>;

const assertRows: Story["play"] = async ({ canvasElement }) => {
  await expect(within(canvasElement).getAllByRole("listitem")).toHaveLength(3);
};

export const Light: Story = { globals: { theme: "light" }, play: assertRows };
export const Across: Story = {
  args: { layout: "across" },
  globals: { theme: "light" },
  play: assertRows,
};
export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertRows,
};
