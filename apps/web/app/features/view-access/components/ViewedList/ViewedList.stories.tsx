import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ViewedList } from "./ViewedList";

const meta: Meta<typeof ViewedList> = {
  title: "6. Pages/View-only access/ViewedList",
  tags: ["visual"],
  component: ViewedList,
  parameters: { layout: "fullscreen" },
  args: {
    items: [
      { id: "a", name: "Alex", endsOn: "2027-03-25" },
      { id: "b", name: null, endsOn: "2027-12-25" },
    ],
    open: true,
    onLeave: fn(),
    leaving: false,
    leaveError: null,
  },
};

export default meta;
type Story = StoryObj<typeof ViewedList>;

export const TwoPeople: Story = {};
export const TwoPeopleDark: Story = { globals: { theme: "dark" } };
export const Nobody: Story = { args: { items: [] } };
export const SwitchedOff: Story = { args: { open: false } };
