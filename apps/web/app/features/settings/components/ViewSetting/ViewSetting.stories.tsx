import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ViewSetting } from "./ViewSetting";

const meta: Meta<typeof ViewSetting> = {
  title: "3. Patterns/Settings/ViewSetting",
  component: ViewSetting,
  parameters: { layout: "padded" },
  args: { clearView: false, onSave: fn(async () => undefined) },
};

export default meta;
type Story = StoryObj<typeof ViewSetting>;

export const FullView: Story = {};
export const ClearViewChosen: Story = { args: { clearView: true } };
export const ClearViewChosenDark: Story = { args: { clearView: true }, globals: { theme: "dark" } };
