import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { APP_PHONE_ALT, APP_PHONE_CAPTION, AppPhone } from "./AppPhone";

const meta: Meta<typeof AppPhone> = {
  title: "3. Patterns/Marketing/AppPhone",
  tags: ["visual"],
  component: AppPhone,
  parameters: { layout: "centered" },
};

export default meta;
type Story = StoryObj<typeof AppPhone>;

const assertPhone: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText(APP_PHONE_CAPTION)).toBeVisible();
  // One capture per theme: the other is undrawn, so it is neither shown nor read out.
  await expect(canvas.getAllByRole("img", { name: APP_PHONE_ALT })).toHaveLength(1);
  await expect(canvas.getByRole("img", { name: APP_PHONE_ALT })).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertPhone };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertPhone,
};
