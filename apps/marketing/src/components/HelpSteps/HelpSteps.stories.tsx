import { HELP_ARTICLES } from "@flump/copy/help/articles";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { HelpSteps } from "./HelpSteps";

const meta: Meta<typeof HelpSteps> = {
  title: "3. Patterns/Marketing/HelpSteps",
  component: HelpSteps,
  parameters: { layout: "padded" },
  args: { article: HELP_ARTICLES.find(({ id }) => id === "close-an-account") },
};

export default meta;
type Story = StoryObj<typeof HelpSteps>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("radio", { name: "Web" })).toBeChecked();
  await expect(canvas.getAllByRole("listitem").length).toBeGreaterThan(1);
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};

export const Phone: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("radio", { name: "Phone" }));
    await expect(canvas.getAllByRole("img").length).toBeGreaterThan(0);
  },
};
