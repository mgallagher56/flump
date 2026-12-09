import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { SectionsYouUse } from "./SectionsYouUse";

const meta: Meta<typeof SectionsYouUse> = {
  title: "3. Patterns/Settings/SectionsYouUse",
  component: SectionsYouUse,
  parameters: { layout: "padded" },
  args: {
    profile: { enabledPages: ["accounts", "budget"], dashboardWidgets: ["accounts"] },
    onSave: fn(async () => undefined),
  },
};

export default meta;
type Story = StoryObj<typeof SectionsYouUse>;

export const Default: Story = {
  play: async ({ args, canvasElement }) => {
    const toggle = within(canvasElement).getByRole("switch", { name: "Self Assessment" });
    await userEvent.click(toggle);
    await expect(args.onSave).toHaveBeenCalledWith({
      enabledPages: ["accounts", "budget", "tax"],
      dashboardWidgets: ["accounts", "tax"],
    });
  },
};

export const SelfAssessmentOn: Story = {
  args: { profile: { enabledPages: ["tax"], dashboardWidgets: ["tax"] } },
};

export const Dark: Story = { globals: { theme: "dark" } };
