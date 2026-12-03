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
 * The redesigned menu (app redesign W4): labelled groups, the footer set as a
 * two-column grid of tiles with Sign out apart below it.
 */
const menuPlay: Story["play"] = async ({ canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  const dialog = body.getByRole("dialog");
  // Each group is a labelled group, not a region landmark.
  await expect(within(dialog).getAllByRole("group").length).toBeGreaterThan(0);
  await expect(within(dialog).queryAllByRole("region")).toHaveLength(0);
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

/** A larger phone (mobile2, 414px): the drawer has room for the two-column footer set. */
export const Menu: Story = {
  globals: { theme: "light" },
  parameters: { viewport: { defaultViewport: "mobile2" } },
  play: menuPlay,
};

export const MenuDark: Story = { ...Menu, globals: { theme: "dark" } };

export const Dark: Story = {
  globals: { theme: "dark" },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.getByRole("dialog")).toBeInTheDocument();
  },
};

/**
 * A 320px phone (Storybook's mobile1 viewport): the drawer is 272px wide and leaves 240px, so the
 * footer set drops to one column and every label stays inside its tile. Nothing scrolls sideways.
 */
const phone320Play: Story["play"] = async ({ canvasElement }) => {
  await expect(window.innerWidth).toBe(320);
  const body = within(canvasElement.ownerDocument.body);
  const dialog = body.getByRole("dialog");
  await expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
  const grid = within(dialog).getByTestId("mobile-drawer-footer-grid");
  await expect(getComputedStyle(grid).gridTemplateColumns.split(" ").length).toBe(1);
  for (const tile of within(grid).getAllByRole("link")) {
    await expect(tile.scrollWidth).toBeLessThanOrEqual(tile.clientWidth);
    const label = tile.querySelector("span:not([data-tile-tone])") as HTMLElement;
    await expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(
      tile.getBoundingClientRect().right,
    );
    await expect(tile.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
  const signOut = within(dialog).getByRole("button", { name: /sign out|logOut/i });
  await expect(signOut.getBoundingClientRect().height).toBeGreaterThanOrEqual(48);
};

export const Phone320: Story = {
  globals: { theme: "light" },
  parameters: { viewport: { defaultViewport: "mobile1" } },
  play: phone320Play,
};

export const Phone320Dark: Story = { ...Phone320, globals: { theme: "dark" } };
