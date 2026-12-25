import type { Meta, StoryObj } from "@storybook/react";
import { expect, waitFor, within } from "@storybook/test";
import { domAs } from "../../testing";
import { AreaTabs } from "./AreaTabs";

const meta: Meta<typeof AreaTabs> = {
  title: "3. Patterns/AreaTabs",
  component: AreaTabs,
  parameters: { layout: "fullscreen" },
  tags: ["visual"],
  args: {
    label: "Income pages",
    activeKey: "tax",
    items: [
      { key: "takeHome", label: "Income", href: "#income" },
      { key: "tax", label: "Self Assessment", href: "#tax" },
      {
        key: "invoicing",
        label: "Work log and invoicing",
        shortLabel: "Work log",
        href: "#invoicing",
      },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof AreaTabs>;

/** Every link is at least 44px tall and the page is never wider than the screen. */
const play: Story["play"] = async ({ canvasElement }) => {
  const row = within(canvasElement).getByRole("navigation", { name: "Income pages" });
  for (const link of within(row).getAllByRole("link")) {
    await expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
  await expect(within(row).getByRole("link", { current: "page" })).toHaveTextContent(
    "Self Assessment",
  );
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = { globals: { theme: "dark" }, play };

/** On a phone the long name gives way to its short one, so three pages fit without scrolling. */
export const Phone: Story = {
  globals: { theme: "light", viewport: { value: "mobile1" } },
  play: async (context) => {
    await play(context);
    const canvas = within(context.canvasElement);
    await expect(canvas.getByRole("link", { name: "Work log" })).toBeVisible();
  },
};

/** Over a page that is one narrower column (Settings), the row starts in from the full width. */
export const Narrow: Story = {
  args: { narrow: true },
  tags: ["!visual"],
  play: async (context) => {
    await play(context);
    const row = within(context.canvasElement).getByRole("navigation", { name: "Income pages" });
    const column = domAs(row.firstElementChild, HTMLElement);
    const gutters =
      Number.parseFloat(getComputedStyle(column).paddingLeft) +
      Number.parseFloat(getComputedStyle(column).paddingRight);
    // 1,024px is the page column (`sizes.5xl`); the 1px allows for rounding.
    await expect(column.getBoundingClientRect().width - gutters).toBeLessThanOrEqual(1025);
  },
};

/** At 200% text the row scrolls inside itself and brings the current page into view. */
export const LargeText: Story = {
  globals: { theme: "light", viewport: { value: "mobile1" } },
  args: { activeKey: "invoicing" },
  tags: ["!visual"],
  // Before the row is drawn, as for a person whose text is already large.
  beforeEach: () => {
    const root = document.documentElement;
    const before = root.style.fontSize;
    root.style.fontSize = "200%";
    return () => {
      root.style.fontSize = before;
    };
  },
  play: async ({ canvasElement }) => {
    const row = within(canvasElement).getByRole("navigation", { name: "Income pages" });
    const scroller = domAs(row.querySelector("ul")?.parentElement, HTMLElement);
    // The start is hidden, so the row did scroll, and the current page (the last) is whole.
    await waitFor(() => expect(scroller.hasAttribute("data-overflow-start")).toBe(true));
    const current = within(row).getByRole("link", { current: "page" }).getBoundingClientRect();
    await expect(current.right).toBeLessThanOrEqual(scroller.getBoundingClientRect().right + 1);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};
