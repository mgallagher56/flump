import { SETTINGS_SWITCH_KEYS } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { SectionsYouUse } from "./SectionsYouUse";

const meta: Meta<typeof SectionsYouUse> = {
  title: "3. Patterns/Settings/SectionsYouUse",
  component: SectionsYouUse,
  parameters: { layout: "padded" },
  args: {
    profile: { enabledPages: ["accounts", "budget"], dashboardWidgets: ["accounts"] },
    switches: SETTINGS_SWITCH_KEYS,
    onSave: fn(async () => undefined),
  },
};

export default meta;
type Story = StoryObj<typeof SectionsYouUse>;

export const Default: Story = {
  play: async ({ args, canvasElement }) => {
    const toggle = within(canvasElement).getAllByRole("switch", { name: "Self Assessment" })[0];
    await userEvent.click(toggle);
    await expect(args.onSave).toHaveBeenCalledWith({
      enabledPages: ["accounts", "budget", "tax"],
      dashboardWidgets: ["accounts", "tax"],
    });
  },
};

export const SomeOn: Story = {
  args: {
    profile: { enabledPages: ["tax", "mortgage", "invoicing"], dashboardWidgets: ["tax"] },
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
