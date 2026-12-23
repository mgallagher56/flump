import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { AUTH_NAV_ROUTES } from "~/components/navigation/navConfig";
import NavMenu from "./NavMenu";

const HOME = { key: "home", route: "/" };

const meta: Meta<typeof NavMenu> = {
  title: "3. Patterns/Navigation/NavMenu",
  component: NavMenu,
  tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof NavMenu>;

const mobileArgs = { routes: [HOME, ...AUTH_NAV_ROUTES] };

export const Mobile: Story = {
  args: mobileArgs,
  play: async ({ canvasElement }) => {
    const menu = within(canvasElement).getByTestId("nav-menu-mobile");
    await expect(within(menu).getByRole("link", { name: /^budget$/i })).toHaveAttribute(
      "href",
      "/app/budget",
    );
  },
};

export const MobileDark: Story = {
  globals: { theme: "dark" },
  args: mobileArgs,
};
