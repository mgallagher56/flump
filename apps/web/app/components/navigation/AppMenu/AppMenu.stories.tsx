import { forcedColoursOn } from "@repo/ui/testing";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { AppMenu } from "./AppMenu";
import { appMenuEntries } from "./appMenuEntries";

const meta: Meta<typeof AppMenu> = {
  title: "3. Patterns/Navigation/AppMenu",
  component: AppMenu,
  args: { entries: appMenuEntries({ enabledPages: [] }) },
  globals: { viewport: { value: "tablet" } },
};
export default meta;
type Story = StoryObj<typeof AppMenu>;

export const Folded: Story = {};

export const OneAreaOpen: Story = {
  play: async ({ canvasElement }) => {
    const menu = within(canvasElement);
    await userEvent.click(menu.getByRole("button", { name: "Savings and retirement" }));
    await userEvent.click(menu.getByRole("button", { name: "Debt and borrowing" }));
    await expect(menu.getByRole("link", { name: "Mortgage" })).toBeVisible();
    await expect(menu.queryByRole("link", { name: "Pension" })).toBeNull();
  },
};
export const OneAreaOpenDark: Story = {
  ...OneAreaOpen,
  globals: { theme: "dark", viewport: { value: "tablet" } },
};

/** Areas not open to the person yet say so under their names. */
export const ComingSoon: Story = {
  args: { entries: appMenuEntries({ enabledPages: [], features: [] }) },
};

/** Real pointer and keyboard input, which `:hover` and `:focus-visible` need; null outside Vitest. */
const realInput = async () => {
  try {
    const { userEvent: real } = await import("vite-plus/test/browser");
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
 * Forced colours drop the menu's hover fill, so a hovered row draws a 1px Highlight outline
 * inside its edge (navPill.styles.ts). A row that is focused and hovered at once keeps its 2px
 * focus ring instead. Rendered in forced colours by the Storybook test runner
 * (@repo/ui/testing, forcedColours.ts); in the Storybook UI, turn forced colours on to see it.
 */
export const ForcedColours: Story = {
  globals: { theme: "light", viewport: { value: "tablet" } },
  parameters: { forcedColors: "active" },
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    // Not the first row, so Shift and Tab has a row before it to move to.
    const [, row] = within(canvasElement)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") !== "page");
    await expect(row).toBeDefined();
    const forced = await forcedColoursOn();
    const real = await realInput();
    if (!forced || row === undefined || real === null) {
      return;
    }

    await real.hover(row);
    await expect(row.matches(":hover")).toBe(true);
    await expect(row.matches(":focus-visible")).toBe(false);
    const hovered = getComputedStyle(row);
    await expect(hovered.outlineStyle).toBe("solid");
    await expect(hovered.outlineWidth).toBe("1px");
    await expect(hovered.outlineOffset).toBe("-1px");
    await expect(hovered.outlineColor).toBe(systemColour(doc, "Highlight"));

    // Reach the row by keyboard so it is focus-visible, with the pointer still over it.
    row.focus();
    await real.keyboard("{Shift>}{Tab}{/Shift}");
    await real.keyboard("{Tab}");
    await real.hover(row);
    await expect(doc.activeElement).toBe(row);
    await expect(row.matches(":focus-visible")).toBe(true);
    await expect(row.matches(":hover")).toBe(true);
    const focused = getComputedStyle(row);
    await expect(focused.outlineStyle).toBe("solid");
    await expect(focused.outlineWidth).toBe("2px");
    await expect(focused.outlineOffset).toBe("2px");

    // The current page's pill is a fill, which forced colours drop, so it draws an outline too.
    const current = within(canvasElement)
      .getAllByRole("link")
      .find((link) => link.getAttribute("aria-current") === "page");
    await expect(current).toBeDefined();
    if (current) {
      await expect(getComputedStyle(current).outlineColor).toBe(systemColour(doc, "Highlight"));
      await expect(getComputedStyle(current).outlineStyle).toBe("solid");
    }
  },
};
