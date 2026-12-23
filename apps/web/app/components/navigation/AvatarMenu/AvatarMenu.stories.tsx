import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import AvatarMenu from "./AvatarMenu";

const meta: Meta<typeof AvatarMenu> = {
  title: "3. Patterns/Navigation/AvatarMenu",
  component: AvatarMenu,
  args: { user: { id: "1", firstName: "Sam", lastName: "Jordan" } },
};
export default meta;
type Story = StoryObj<typeof AvatarMenu>;

export const Closed: Story = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: /account menu/i });
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  },
};

export const Open: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: /account menu/i });
    await userEvent.click(trigger);
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    // The two account pages, the way to switch features on and off, then the tools and Sign out.
    await expect(canvas.getAllByRole("menuitem").map((el) => el.textContent?.trim())).toEqual([
      "Profile",
      "Settings",
      "Add or remove features",
      "Connect AI",
      "Calculators",
      "Money guides",
      "Where to get help with money",
      "Send feedback",
      "Sign out",
    ]);
    await userEvent.keyboard("{Escape}");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  },
};

export const Dark: Story = {
  globals: { theme: "dark" },
  play: Open.play,
};
