import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { DocumentIllustration } from "./DocumentIllustration";

const meta: Meta<typeof DocumentIllustration> = {
  title: "2. Primitives/DocumentIllustration",
  component: DocumentIllustration,
  parameters: { layout: "padded" },
  args: { scene: "empty-debt", size: "md" },
};

export default meta;
type Story = StoryObj<typeof DocumentIllustration>;

const play: Story["play"] = async ({ canvasElement }) => {
  // The picture is an ornament: nothing is exposed as an image.
  await expect(within(canvasElement).queryAllByRole("img")).toHaveLength(0);
  const svgs = Array.from(canvasElement.querySelectorAll<SVGSVGElement>("svg"));
  await expect(svgs.length).toBeGreaterThan(0);
  for (const svg of svgs) {
    // Every ornament is hidden from assistive technology, on itself or an ancestor.
    await expect(svg.closest('[aria-hidden="true"]')).not.toBeNull();
  }
  const outer = svgs.filter((svg) => svg.parentElement?.closest("svg") === null);
  for (const svg of outer) {
    await expect(svg.getAttribute("aria-hidden")).toBe("true");
    await expect(svg.getAttribute("focusable")).toBe("false");
    // Settle is off by default: no settle hook and no animation.
    await expect(svg.hasAttribute("data-scene-settle")).toBe(false);
    await expect(getComputedStyle(svg).animationName).toBe("none");
  }
};

export const Default: Story = { globals: { theme: "light" }, play };

export const DefaultDark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};

export const OrbPalette: Story = {
  args: { scene: "feature-ai-connection", palette: "orb", size: "sm" },
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const svg = canvasElement.querySelector("svg");
    await expect(svg?.getAttribute("data-palette")).toBe("orb");
    await expect(svg?.getAttribute("focusable")).toBe("false");
  },
};

export const Settle: Story = {
  args: { settle: true },
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const svg = canvasElement.querySelector("svg");
    await expect(svg?.hasAttribute("data-scene-settle")).toBe(true);
    await expect(svg?.getAttribute("aria-hidden")).toBe("true");
  },
};
