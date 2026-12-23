import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { FlumpLogo } from "./FlumpLogo";

const row = css({
  display: "flex",
  alignItems: "flex-end",
  gap: "6",
  p: "6",
  backgroundColor: "surface.canvas",
});

const meta: Meta<typeof FlumpLogo> = {
  title: "2. Primitives/FlumpLogo",
  component: FlumpLogo,
  parameters: { layout: "padded" },
  render: () => (
    <div className={row}>
      <FlumpLogo label="Flump" size="sm" />
      <FlumpLogo label="Flump" size="md" />
      <FlumpLogo label="Flump" size="lg" />
    </div>
  ),
};

export default meta;
type Story = StoryObj<typeof FlumpLogo>;

/** The colour a CSS variable resolves to in the current theme, as the browser computes it. */
const resolved = (variable: string, host: HTMLElement) => {
  const probe = document.createElement("span");
  probe.style.color = `var(${variable})`;
  host.append(probe);
  const colour = getComputedStyle(probe).color;
  probe.remove();
  return colour;
};

/** The bubble tints, back to front. */
const BUBBLES = ["violet", "sky", "teal"] as const;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const logos = canvas.getAllByRole("img", { name: "Flump" });
  await expect(logos).toHaveLength(3);
  // Every stop resolves to the logo's own tokens in this theme, not the black an unresolved stop
  // colour falls back to (owner report, 25 Nov 2026).
  for (const logo of logos) {
    const gradients = Array.from(logo.querySelectorAll("radialGradient")).slice(2);
    // Each bubble has a body in its own colour, then the glint's sheen, and no second colour.
    await expect(gradients).toHaveLength(BUBBLES.length * 2);
    for (const [i, tone] of BUBBLES.entries()) {
      for (const [j, token] of [tone, "glint"].entries()) {
        const stops = Array.from(gradients[i * 2 + j]?.querySelectorAll("stop") ?? []);
        await expect(stops.length).toBeGreaterThan(0);
        for (const stop of stops) {
          await expect(getComputedStyle(stop).stopColor).toBe(
            resolved(`--colors-logo-${token}`, canvasElement),
          );
        }
      }
    }
  }
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = { globals: { theme: "dark" }, play };
