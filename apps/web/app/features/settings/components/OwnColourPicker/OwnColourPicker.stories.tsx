import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { OwnColourPicker } from "./OwnColourPicker";

const meta: Meta<typeof OwnColourPicker> = {
  title: "3. Patterns/Settings/OwnColourPicker",
  component: OwnColourPicker,
  parameters: { layout: "padded" },
  args: { colour: "orchid", start: "orchid", saving: false, onSave: fn() },
};

export default meta;
type Story = StoryObj<typeof OwnColourPicker>;

export const Open: Story = {};
export const OpenDark: Story = { globals: { theme: "dark" } };
export const AlreadySaved: Story = { args: { colour: "#d5a0d8", start: "#d5a0d8" } };
