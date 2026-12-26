import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { saveAdvertAnswer } from "../../utils/advertChoice";
import { ADVERT_CHOICE_LABEL, ADVERT_NOTHING, AdvertChoice } from "./AdvertChoice";

const meta: Meta<typeof AdvertChoice> = {
  title: "3. Patterns/Marketing/AdvertChoice",
  component: AdvertChoice,
  beforeEach: () => {
    saveAdvertAnswer(null);
    return () => saveAdvertAnswer(null);
  },
};

export default meta;
type Story = StoryObj<typeof AdvertChoice>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText(ADVERT_NOTHING)).toBeVisible();
  const button = canvas.getByRole("button", { name: ADVERT_CHOICE_LABEL });
  await userEvent.click(button);
  await expect(button).toHaveAttribute("aria-pressed", "true");
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};
