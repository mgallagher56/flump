import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { PhoneTabsSetting } from "./PhoneTabsSetting";

const meta: Meta<typeof PhoneTabsSetting> = {
  title: "3. Patterns/Settings/PhoneTabsSetting",
  component: PhoneTabsSetting,
  parameters: { layout: "padded" },
  args: { phoneTabs: null, enabledPages: [], onSave: fn(async () => undefined) },
};

export default meta;
type Story = StoryObj<typeof PhoneTabsSetting>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const second = canvas.getByRole("combobox", { name: "Second tab" });
    await expect(second).toHaveValue("accounts");
    // Budget is already the third tab, so the two swap.
    await userEvent.selectOptions(second, "budget");
    await expect(args.onSave).toHaveBeenCalledWith({
      phoneTabs: ["budget", "accounts", "takeHome"],
    });
  },
};

export const Picked: Story = {
  args: { phoneTabs: ["debt", "pension", "mortgage"] },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Use the default tabs" }));
    await expect(args.onSave).toHaveBeenCalledWith({ phoneTabs: null });
  },
};

export const SwitchedOffPick: Story = {
  args: { phoneTabs: ["tax", "accounts", "budget"], enabledPages: ["accounts", "budget"] },
};

export const SaveFails: Story = {
  args: {
    onSave: fn(async () => {
      throw new Error("failed");
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: "Fourth tab" }), "savings");
    await expect(await canvas.findByRole("alert")).toBeDefined();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };

export const PickedDark: Story = { ...Picked, globals: { theme: "dark" } };
