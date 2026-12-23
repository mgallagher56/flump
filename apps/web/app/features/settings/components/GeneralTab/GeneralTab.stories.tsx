import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import { GeneralTab } from "./GeneralTab";

const meta: Meta<typeof GeneralTab> = {
  title: "3. Patterns/Settings/GeneralTab",
  component: GeneralTab,
  parameters: { layout: "padded" },
  args: { profile: { ...DEFAULT_PROFILE, checkInDay: 1 } },
};

export default meta;
type Story = StoryObj<typeof GeneralTab>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The area switches have their own page, What you use.
    await expect(canvas.queryByRole("switch", { name: "Self Assessment" })).toBeNull();
    await expect(canvas.getByRole("switch", { name: "Reduce motion" })).toBeInTheDocument();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
