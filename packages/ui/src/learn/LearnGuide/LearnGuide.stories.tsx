import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { getLearnGuide } from "../learnGuides";
import { LearnGuide } from "./LearnGuide";

const debt = getLearnGuide("understanding-debt");

const meta: Meta<typeof LearnGuide> = {
  title: "3. Patterns/LearnGuide",
  component: LearnGuide,
  parameters: { layout: "padded" },
  args: { guide: debt },
};

export default meta;
type Story = StoryObj<typeof LearnGuide>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("heading", { name: "What APR means" })).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Debt payoff methods compared" })).toBeVisible();
  await expect(canvas.getByRole("complementary", { name: "Debt advice" })).toBeVisible();
};

/** A guide with a list, calculators and the fixed debt help line. */
export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = { globals: { theme: "dark" }, play };

/** The pensions guide: GOV.UK links and the fixed pension guidance line, no calculators. */
export const Pensions: Story = {
  globals: { theme: "light" },
  args: { guide: getLearnGuide("understanding-pensions") },
};
