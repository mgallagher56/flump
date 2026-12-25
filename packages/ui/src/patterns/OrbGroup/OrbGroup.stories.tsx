import type { Meta, StoryObj } from "@storybook/react";
import { expect, waitFor } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { REDUCE_MOTION_ATTRIBUTE } from "../../hooks/usePrefersReducedMotion";
import { domAs } from "../../testing";
import { HeroFigure } from "../HeroFigure/HeroFigure";
import { PageHeader } from "../PageHeader/PageHeader";
import { OrbGroup } from "./OrbGroup";

/**
 * The page header's three orbs (A4, G6), drifting on a 16 second cycle, each on its own phase.
 * Still under reduced motion and the header's Pause motion; paused off screen and in a hidden tab.
 */
const meta: Meta<typeof OrbGroup> = {
  title: "3. Patterns/OrbGroup",
  component: OrbGroup,
  args: { area: "debt" },
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ position: "relative", minHeight: "160px", maxWidth: "640px" })}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof OrbGroup>;

const groupOf = (canvas: HTMLElement) =>
  domAs(canvas.querySelector("[data-orb-group]"), HTMLElement);

const ornamentPlay: Story["play"] = async ({ canvasElement }) => {
  const group = groupOf(canvasElement);
  await expect(group).toHaveAttribute("aria-hidden", "true");
  await expect(group.querySelectorAll("a, button, input, [tabindex]")).toHaveLength(0);
  // Debt is violet, teal and sky, never rose.
  const tones = [...group.querySelectorAll("[data-orb]")].map((o) =>
    o.getAttribute("data-orb-tone"),
  );
  await expect(tones).toEqual(["violet", "teal", "sky"]);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  await waitFor(() =>
    expect(group.getAttribute("data-motion-state")).toBe(reduced ? "still" : "running"),
  );
};

export const Light: Story = { globals: { theme: "light" }, play: ornamentPlay };

export const Dark: Story = { globals: { theme: "dark" }, play: ornamentPlay };

/** The Pause motion choice: no animation at all, every orb at rest. */
export const Paused: Story = {
  play: async ({ canvasElement }) => {
    const root = canvasElement.ownerDocument.documentElement;
    root.setAttribute(REDUCE_MOTION_ATTRIBUTE, "reduce");
    try {
      const group = groupOf(canvasElement);
      await waitFor(() => expect(group.getAttribute("data-motion-state")).toBe("still"));
      for (const orb of group.querySelectorAll<HTMLElement>("[data-orb]")) {
        await expect(getComputedStyle(orb).animationName).toBe("none");
      }
    } finally {
      root.removeAttribute(REDUCE_MOTION_ATTRIBUTE);
    }
  },
};

/** Forced colours: the group leaves the page. Chromatic renders this with forced colours on. */
export const ForcedColours: Story = {
  parameters: { chromatic: { forcedColors: "active" } },
  play: async ({ canvasElement }) => {
    const forced = window.matchMedia("(forced-colors: active)").matches;
    await expect(getComputedStyle(groupOf(canvasElement)).display === "none").toBe(forced);
  },
};

/** From md, a page that opens with a card: two larger orbs, still, partly behind its top edge. */
export const BehindTheFirstCard: Story = {
  render: () => (
    <div className={css({ display: "flex", flexDirection: "column" })}>
      <PageHeader title="Your savings" description="Your balances and history." orbs="savings" />
      <HeroFigure label="Total savings" value={17_600} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    if (!window.matchMedia("(min-width: 48rem)").matches) {
      return;
    }
    const card = domAs(canvasElement.querySelector("[data-hero-figure]"), HTMLElement);
    const words = [...canvasElement.querySelectorAll("[data-page-header] :is(h1, p)")].map((line) =>
      line.getBoundingClientRect(),
    );
    await expect(words).toHaveLength(2);
    const top = card.getBoundingClientRect().top;
    await expect(getComputedStyle(card).position).toBe("relative");
    const orbs = [...groupOf(canvasElement).querySelectorAll<HTMLElement>("[data-orb]")];
    const boxes = orbs.map((orb) => orb.getBoundingClientRect());
    for (const box of boxes.slice(0, 2)) {
      await expect(box.top).toBeLessThan(top);
      await expect(box.bottom).toBeGreaterThan(top);
      // Beside or below every line of the header's words, never behind one.
      for (const line of words) {
        await expect(box.left >= line.right || box.top >= line.bottom).toBe(true);
      }
    }
    await expect(boxes.map((box) => box.width > 0)).toEqual([true, true, false]);
    await expect(orbs.map((orb) => getComputedStyle(orb).animationName)).toEqual([
      "none",
      "none",
      "none",
    ]);
  },
};
