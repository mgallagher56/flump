import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { SectionBand } from "./SectionBand";

const placeholder = css({
  p: "10",
  textAlign: "center",
  borderWidth: "1px",
  borderStyle: "dashed",
  borderColor: "border",
  borderRadius: "card",
  // Inherits the band's text colour, so it reads on the hero and contrast bands too.
  color: "inherit",
});

const meta: Meta<typeof SectionBand> = {
  title: "3. Patterns/SectionBand",
  component: SectionBand,
  parameters: { layout: "fullscreen" },
  args: {
    id: "story-band",
    title: "See your money in one place",
    subtitle: "A short line under the section title.",
    children: <div className={placeholder}>Section content</div>,
  },
  argTypes: {
    tone: { control: "select", options: ["canvas", "card", "teal", "hero", "contrast"] },
  },
};

export default meta;
type Story = StoryObj<typeof SectionBand>;

const assertBand: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("region", { name: "See your money in one place" }),
  ).toBeInTheDocument();
};

const dark = { globals: { theme: "dark" }, parameters: { backgrounds: { default: "dark" } } };

export const Canvas: Story = { args: { tone: "canvas" }, play: assertBand };
export const Teal: Story = { args: { tone: "teal" }, play: assertBand };
export const CanvasDark: Story = { ...dark, args: { tone: "canvas" }, play: assertBand };
export const TealDark: Story = { ...dark, args: { tone: "teal" }, play: assertBand };
export const Card: Story = { args: { tone: "card" }, play: assertBand };
export const CardDark: Story = { ...dark, args: { tone: "card" }, play: assertBand };
export const Hero: Story = { args: { tone: "hero" }, play: assertBand };
export const HeroDark: Story = { ...dark, args: { tone: "hero" }, play: assertBand };
export const Contrast: Story = { args: { tone: "contrast" }, play: assertBand };
export const ContrastDark: Story = { ...dark, args: { tone: "contrast" }, play: assertBand };

export const CentredNarrow: Story = {
  args: { tone: "teal", align: "center", width: "narrow", size: "compact" },
  play: assertBand,
};

export const AppVariant: Story = {
  parameters: { layout: "padded" },
  args: {
    variant: "app",
    id: "where-you-stand",
    title: "Where you stand",
    subtitle: "Your main figures this month. Sample data.",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("region", { name: "Where you stand" })).toBeInTheDocument();
    await expect(
      canvas.getByRole("heading", { level: 2, name: "Where you stand" }),
    ).toBeInTheDocument();
  },
};

export const AppVariantDark: Story = {
  ...AppVariant,
  globals: { theme: "dark" },
  parameters: { layout: "padded", backgrounds: { default: "dark" } },
};

/** Grain on a band (app redesign 2.4; no prototype reference): opt-in, never on the canvas. */
const grainPlay =
  (theme: "light" | "dark", grain: "standard" | "figure"): Story["play"] =>
  async (ctx) => {
    await assertBand?.(ctx);
    const band = ctx.canvasElement.querySelector<HTMLElement>("[data-grain]");
    await expect(band?.getAttribute("data-grain")).toBe(grain);
    await expect(getComputedStyle(band as HTMLElement).backgroundImage).toContain(
      `grain-${grain}-${theme}`,
    );
  };

export const GrainCard: Story = {
  globals: { theme: "light" },
  args: { tone: "card", grain: "standard" },
  play: grainPlay("light", "standard"),
};
export const GrainCardDark: Story = {
  ...dark,
  args: { tone: "card", grain: "standard" },
  play: grainPlay("dark", "standard"),
};
export const GrainHero: Story = {
  globals: { theme: "light" },
  args: { tone: "hero", grain: "figure" },
  play: grainPlay("light", "figure"),
};
export const GrainHeroDark: Story = {
  ...dark,
  args: { tone: "hero", grain: "figure" },
  play: grainPlay("dark", "figure"),
};
