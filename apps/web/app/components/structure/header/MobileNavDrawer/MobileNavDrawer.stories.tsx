import { forcedColoursOn } from "@repo/ui/testing";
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
    const label = tile.querySelector<HTMLElement>("span:not([data-tile-tone])");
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

/** Real pointer and keyboard input, which `:hover` and `:focus-visible` need; null outside Vitest. */
const realInput = async () => {
  try {
    const { userEvent: real } = (await import("vite-plus/test/browser")) as unknown as {
      userEvent: {
        hover: (element: Element) => Promise<void>;
        keyboard: (text: string) => Promise<void>;
      };
    };
    return real;
  } catch {
    return null;
  }
};

/** The colour a system colour keyword resolves to here, as getComputedStyle reports colours. */
const systemColour = (doc: Document, keyword: string) => {
  const probe = doc.createElement("span");
  probe.style.color = keyword;
  doc.body.append(probe);
  const colour = getComputedStyle(probe).color;
  probe.remove();
  return colour;
};

/**
 * Forced colours drop the drawer's hover fill, so a hovered row draws a 1px Highlight outline
 * inside its edge (navPill.styles.ts). A row that is focused and hovered at once keeps its 2px
 * focus ring instead. Rendered in forced colours by the Storybook test runner
 * (@repo/ui/testing, forcedColours.ts); in the Storybook UI, turn forced colours on to see it.
 */
export const ForcedColours: Story = {
  globals: { theme: "light" },
  parameters: { forcedColors: "active", viewport: { defaultViewport: "mobile2" } },
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    const dialog = within(doc.body).getByRole("dialog");
    const grid = within(dialog).getByTestId("mobile-drawer-footer-grid");
    const tile = within(grid)
      .getAllByRole("link")
      .find((link) => link.getAttribute("aria-current") !== "page");
    await expect(tile).toBeDefined();
    const forced = await forcedColoursOn();
    const real = await realInput();
    if (!forced || tile === undefined || real === null) {
      return;
    }

    await real.hover(tile);
    await expect(tile.matches(":hover")).toBe(true);
    await expect(tile.matches(":focus-visible")).toBe(false);
    const hovered = getComputedStyle(tile);
    await expect(hovered.outlineStyle).toBe("solid");
    await expect(hovered.outlineWidth).toBe("1px");
    await expect(hovered.outlineOffset).toBe("-1px");
    await expect(hovered.outlineColor).toBe(systemColour(doc, "Highlight"));

    // Reach the tile by keyboard so it is focus-visible, with the pointer still over it.
    tile.focus();
    await real.keyboard("{Shift>}{Tab}{/Shift}");
    await real.keyboard("{Tab}");
    await real.hover(tile);
    await expect(doc.activeElement).toBe(tile);
    await expect(tile.matches(":focus-visible")).toBe(true);
    await expect(tile.matches(":hover")).toBe(true);
    const focused = getComputedStyle(tile);
    await expect(focused.outlineStyle).toBe("solid");
    await expect(focused.outlineWidth).toBe("2px");
    await expect(focused.outlineOffset).toBe("2px");
  },
};
