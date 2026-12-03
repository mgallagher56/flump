import type { Meta, StoryObj } from "@storybook/react";
import { expect } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { domAs } from "../../testing";
import { OrbImage } from "./OrbImage";
import type { OrbTone } from "./OrbImage";

const TONES: Array<OrbTone> = ["sky", "teal", "violet", "rose"];

/**
 * One orb: the marketing orb as an image for the theme, masked to its disc with no rim (A4).
 * `quiet` (60%) sits beside empty states and pictures; `still` (85%) is the error card's orb.
 * None of them moves by itself.
 */
const meta: Meta<typeof OrbImage> = {
  title: "2. Primitives/OrbImage",
  component: OrbImage,
  args: { tone: "sky", size: 92 },
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof OrbImage>;

const row = css({ display: "flex", gap: "6", alignItems: "center", flexWrap: "wrap" });

const AllTones = () => (
  <div className={row}>
    {TONES.map((tone) => (
      <OrbImage key={tone} size={92} tone={tone} />
    ))}
    <OrbImage emphasis="quiet" size={64} tone="sky" />
    <OrbImage emphasis="still" size={44} tone="sky" />
  </div>
);

const decorativePlay: Story["play"] = async ({ canvasElement }) => {
  const orbs = [...canvasElement.querySelectorAll<HTMLElement>("[data-orb-tone]")];
  await expect(orbs).toHaveLength(6);
  for (const orb of orbs) {
    await expect(orb).toHaveAttribute("aria-hidden", "true");
    await expect(orb.hasAttribute("tabindex")).toBe(false);
    // The box is reserved before the image arrives: as wide as it is tall.
    const box = orb.getBoundingClientRect();
    await expect(Math.round(box.width)).toBe(Math.round(box.height));
    await expect(getComputedStyle(orb).animationName).toBe("none");
  }
  const quiet = domAs(
    orbs.find((o) => o.dataset.orbEmphasis === "quiet"),
    HTMLElement,
  );
  await expect(getComputedStyle(quiet).opacity).toBe("0.6");
  const still = domAs(
    orbs.find((o) => o.dataset.orbEmphasis === "still"),
    HTMLElement,
  );
  await expect(getComputedStyle(still).opacity).toBe("0.85");
};

export const Light: Story = {
  globals: { theme: "light" },
  render: () => <AllTones />,
  play: decorativePlay,
};

export const Dark: Story = {
  globals: { theme: "dark" },
  render: () => <AllTones />,
  play: decorativePlay,
};

/**
 * Forced colours: the orbs leave the page, since an image would draw over the system colours.
 * Chromatic renders this story with forced colours on; the play checks it wherever they are.
 */
export const ForcedColours: Story = {
  parameters: { chromatic: { forcedColors: "active" } },
  render: () => <AllTones />,
  play: async ({ canvasElement }) => {
    const forced = window.matchMedia("(forced-colors: active)").matches;
    for (const orb of canvasElement.querySelectorAll<HTMLElement>("[data-orb-tone]")) {
      await expect(getComputedStyle(orb).display === "none").toBe(forced);
    }
  },
};
