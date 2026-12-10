import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { QuickActionsSetting } from "./QuickActionsSetting";

const meta: Meta<typeof QuickActionsSetting> = {
  title: "3. Patterns/Settings/QuickActionsSetting",
  component: QuickActionsSetting,
  parameters: { layout: "padded" },
  args: { quickActions: null, enabledPages: [], onSave: fn(async () => undefined) },
};

export default meta;
type Story = StoryObj<typeof QuickActionsSetting>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const fourth = canvas.getByRole("combobox", { name: "Fourth action" });
    await expect(fourth).toHaveValue("");
    await userEvent.selectOptions(fourth, "addDebt");
    await expect(args.onSave).toHaveBeenCalledWith({
      quickActions: ["addExpense", "addAccount", "checkIn", "addDebt"],
    });
  },
};

export const Picked: Story = {
  args: { quickActions: ["addDebt", "addPensionPot"] },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Use the default actions" }));
    await expect(args.onSave).toHaveBeenCalledWith({ quickActions: null });
  },
};

export const SwitchedOffPick: Story = {
  args: { quickActions: ["addDebt", "addAccount"], enabledPages: ["accounts", "budget"] },
};

export const SaveFails: Story = {
  args: {
    onSave: fn(async () => {
      throw new Error("failed");
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(
      canvas.getByRole("combobox", { name: "Fourth action" }),
      "addSavingsAccount",
    );
    await expect(await canvas.findByRole("alert")).toBeDefined();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };

export const PickedDark: Story = { ...Picked, globals: { theme: "dark" } };
