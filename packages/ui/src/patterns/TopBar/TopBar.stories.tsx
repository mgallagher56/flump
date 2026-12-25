import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { domAs } from "../../testing";
import { sampleNavItems } from "../AppShell/AppShell.fixtures";
import { TopBar } from "./TopBar";

const meta: Meta<typeof TopBar> = {
  title: "3. Patterns/TopBar",
  component: TopBar,
  parameters: { layout: "fullscreen" },
  args: {
    items: sampleNavItems,
    activeKey: "home",
    logo: <strong>Flump</strong>,
    actions: <button type="button">Account</button>,
  },
};

export default meta;
type Story = StoryObj<typeof TopBar>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  const trigger = canvas.getByRole("button", { name: "Plan" });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(trigger);
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await userEvent.keyboard("{Escape}");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
};

export const Light: Story = {
  globals: { viewport: { value: "desktop" }, theme: "light" },
  play,
};

export const Dark: Story = { globals: { theme: "dark" }, play };

export const Collapsed: Story = {
  args: { onMenuClick: () => undefined },
  globals: { viewport: { value: "mobile1" }, theme: "light" },
};

/** The menu button before the logo, for a menu that opens from the left (the web app). */
export const MenuAtStart: Story = {
  args: { menuSide: "start", onMenuClick: () => undefined },
  globals: { viewport: { value: "mobile1" }, theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const menu = canvas.getByRole("button", { name: "Open menu" }).getBoundingClientRect();
    const logo = canvas.getByText("Flump").getBoundingClientRect();
    await expect(menu.right).toBeLessThanOrEqual(logo.left);
  },
};

export const MenuAtStartDark: Story = {
  ...MenuAtStart,
  globals: { ...MenuAtStart.globals, theme: "dark" },
};

/**
 * Tablet (768px to 1023px): `wideOnly` links leave the inline bar and the menu button stays
 * (`menuBelow="wide"`), as on the marketing site.
 */
export const Tablet: Story = {
  args: {
    items: [
      ...sampleNavItems.slice(0, 2),
      { key: "extra", label: "Lower priority", href: "/extra", wideOnly: true },
    ],
    menuBelow: "wide",
    onMenuClick: () => undefined,
  },
  globals: { viewport: { value: "tablet" }, theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Open menu" })).toBeInTheDocument();
  },
};

export const TabletDark: Story = {
  ...Tablet,
  globals: { ...Tablet.globals, theme: "dark" },
};

/**
 * Tablet with `linksFrom="wide"` as well: the menu button and no inline links, so the navigation
 * never shows twice (marketing, P72). From 1024px the links show and the button goes.
 */
export const TabletMenuOnly: Story = {
  args: { menuBelow: "wide", linksFrom: "wide", onMenuClick: () => undefined },
  globals: { viewport: { value: "tablet" }, theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const wide = window.matchMedia("(min-width: 64rem)").matches;
    const nav = domAs(canvasElement.querySelector('nav[aria-label="Primary"]'), HTMLElement);
    await expect(getComputedStyle(nav).display === "none").toBe(!wide);
    if (!wide) {
      await expect(canvas.getByRole("button", { name: "Open menu" })).toBeVisible();
    }
  },
};

export const TabletMenuOnlyDark: Story = {
  ...TabletMenuOnly,
  globals: { ...TabletMenuOnly.globals, theme: "dark" },
};

/** App redesign 2.11: a top light with no grain, the blur kept, a lit lower edge. */
const surfacePlay =
  (base: Story): Story["play"] =>
  async (ctx) => {
    await base.play?.(ctx);
    const bar = domAs(ctx.canvasElement.querySelector("header"), HTMLElement);
    const style = getComputedStyle(bar);
    await expect(style.backgroundImage).not.toContain("grain");
    await expect(style.backdropFilter).toBe("blur(14px)");
    await expect(style.boxShadow).toContain("inset");
  };

export const SurfaceLight: Story = { ...Light, play: surfacePlay(Light) };
export const SurfaceDark: Story = { ...Dark, play: surfacePlay(Dark) };

/** The Plan flyout open with Pension still to come (rollout flags): its tag sits inside the link. */
const comingSoonItems = sampleNavItems.map((item) =>
  item.key === "plan" && item.children
    ? {
        ...item,
        children: item.children.map((child) =>
          child.key === "pension" ? { ...child, badge: "Coming soon" } : child,
        ),
      }
    : item,
);

const openPlan: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("button", { name: "Plan" }));
  await expect(canvas.getByRole("link", { name: /Pension.*Coming soon/ })).toBeVisible();
};

export const FlyoutComingSoon: Story = {
  args: { items: comingSoonItems },
  globals: { viewport: { value: "desktop" }, theme: "light" },
  play: openPlan,
};

export const FlyoutComingSoonDark: Story = {
  ...FlyoutComingSoon,
  globals: { ...FlyoutComingSoon.globals, theme: "dark" },
};

/** A line over the bar, held at the top with it. */
export const WithBanner: Story = {
  args: { banner: <p>Example figures</p> },
  play: async ({ canvasElement }) => {
    const banner = within(canvasElement).getByText("Example figures").getBoundingClientRect();
    const logo = within(canvasElement).getByText("Flump").getBoundingClientRect();
    await expect(banner.bottom).toBeLessThanOrEqual(logo.top);
  },
};

export const WithBannerDark: Story = { ...WithBanner, globals: { theme: "dark" } };
