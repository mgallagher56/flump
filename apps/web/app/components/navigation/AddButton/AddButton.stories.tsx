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
  // Asked for each time: the button is drawn again once its menu has loaded.
  const add = () => within(canvasElement).getByRole("button", { name: "Add" });
  await waitFor(() => expect(add()).toHaveAttribute("aria-haspopup", "menu"));
  await userEvent.click(add());
  const item = await within(document.body).findByRole("menuitem", { name: "Choose quick actions" });
  await waitFor(() => expect(item).toBeVisible());
};

export const Closed: Story = {};
export const ClosedDark: Story = { globals: { theme: "dark" } };
export const Open: Story = { play: openMenu };
export const OpenDark: Story = { globals: { theme: "dark" }, play: openMenu };
