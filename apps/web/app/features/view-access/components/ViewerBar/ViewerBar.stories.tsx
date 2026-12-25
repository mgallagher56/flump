import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ViewerBar } from "./ViewerBar";

const meta: Meta<typeof ViewerBar> = {
  title: "6. Pages/View-only access/ViewerBar",
  component: ViewerBar,
  args: { onPrint: fn() },
};

export default meta;
type Story = StoryObj<typeof ViewerBar>;

export const OnFigures: Story = {};
export const OnFiguresDark: Story = { globals: { theme: "dark" } };
export const OnTheList: Story = { args: { onList: true, onPrint: undefined } };
