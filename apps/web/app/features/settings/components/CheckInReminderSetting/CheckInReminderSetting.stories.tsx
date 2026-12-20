import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { CheckInReminderSetting } from "./CheckInReminderSetting";

const meta: Meta<typeof CheckInReminderSetting> = {
  title: "3. Patterns/Settings/CheckInReminderSetting",
  component: CheckInReminderSetting,
  parameters: { layout: "padded" },
  args: { optedIn: false, pending: false, failed: false, onToggle: fn() },
};

export default meta;
type Story = StoryObj<typeof CheckInReminderSetting>;

export const Off: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole("switch", { name: "Email me a reminder" });
    await expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await expect(args.onToggle).toHaveBeenCalledWith(true);
  },
};

export const On: Story = { args: { optedIn: true } };

export const Saving: Story = { args: { optedIn: true, pending: true } };

export const SaveFails: Story = {
  args: { failed: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("We could not save that change.");
  },
};

export const Dark: Story = { args: { optedIn: true }, globals: { theme: "dark" } };
