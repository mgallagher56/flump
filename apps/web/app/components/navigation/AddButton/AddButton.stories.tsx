import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { AddButton } from "./AddButton";

const meta: Meta<typeof AddButton> = {
  title: "3. Patterns/Navigation/AddButton",
  component: AddButton,
};
export default meta;
type Story = StoryObj<typeof AddButton>;

const openMenu: Story["play"] = async ({ canvasElement }) => {
  const add = within(canvasElement).getByRole("button", { name: "Add" });
  await waitFor(() => expect(add).toHaveAttribute("aria-haspopup", "menu"));
  await userEvent.click(add);
  await expect(
    await within(document.body).findByRole("menuitem", { name: "Choose quick actions" }),
  ).toBeVisible();
};

export const Closed: Story = {};
export const ClosedDark: Story = { globals: { theme: "dark" } };
export const Open: Story = { play: openMenu };
export const OpenDark: Story = { globals: { theme: "dark" }, play: openMenu };
