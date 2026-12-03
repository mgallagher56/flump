import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import MobileNavDrawer from "./MobileNavDrawer";

const meta: Meta<typeof MobileNavDrawer> = {
  title: "3. Patterns/Navigation/MobileNavDrawer",
  component: MobileNavDrawer,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen", viewport: { defaultViewport: "mobile1" } },
  args: {
    isOpen: true,
    user: { id: "1", email: "sam@example.com", name: "Sam Taylor" },
    onClose: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof MobileNavDrawer>;

export const SignedIn: Story = {
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByLabelText("Close navigation menu"));
    await expect(args.onClose).toHaveBeenCalled();
  },
};

export const SignedOut: Story = {
  args: { user: null },
  parameters: { router: { loaderData: { user: null, inviteOnly: false } } },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.getByRole("link", { name: /sign up/i })).toHaveAttribute("href", "/signup");
  },
};

/** While the beta is invite-only the drawer offers "Sign in" and no "Sign up". */
export const SignedOutInviteOnly: Story = {
  args: { user: null },
  parameters: { router: { loaderData: { user: null, inviteOnly: true } } },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.queryByRole("link", { name: /sign up/i })).toBeNull();
    await expect(body.getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login");
  },
};

/**
 * The redesigned menu (app redesign W4): groups as labelled sections, the footer set as a
 * two-column grid of tiles with Sign out apart below it.
 */
const menuPlay: Story["play"] = async ({ canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  const dialog = body.getByRole("dialog");
  await expect(within(dialog).getAllByRole("region").length).toBeGreaterThan(0);
  const grid = within(dialog).getByTestId("mobile-drawer-footer-grid");
  await expect(getComputedStyle(grid).display).toBe("grid");
  await expect(getComputedStyle(grid).gridTemplateColumns.split(" ").length).toBe(2);
  const signOut = within(dialog).getByRole("button", { name: /sign out|logOut/i });
  await expect(grid.contains(signOut)).toBe(false);
  // Every footer tile keeps a 44px target.
  for (const link of within(grid).getAllByRole("link")) {
    await expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
};

export const Menu: Story = { globals: { theme: "light" }, play: menuPlay };

export const MenuDark: Story = { globals: { theme: "dark" }, play: menuPlay };

export const Dark: Story = {
  globals: { theme: "dark" },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.getByRole("dialog")).toBeInTheDocument();
  },
};

export const ForcedColours: Story = {
  parameters: { chromatic: { forcedColors: "active" } },
  play: menuPlay,
};
