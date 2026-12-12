import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import AccountsLink from "./AccountsLink";

/**
 * The top bar's Accounts link, signed in, from the nav breakpoint. Accounts left the main menu
 * (owner decision, 12 December 2026), so this keeps it one click from every page.
 */
const meta: Meta<typeof AccountsLink> = {
  title: "3. Patterns/Structure/AccountsLink",
  component: AccountsLink,
  tags: ["autodocs", "visual"],
};

export default meta;
type Story = StoryObj<typeof AccountsLink>;

const named: Story["play"] = async ({ canvasElement }) => {
  const link = within(canvasElement).getByRole("link", { name: "Accounts" });
  await expect(link).toHaveAttribute("href", "/app/accounts");
};

export const Light: Story = { globals: { theme: "light" }, play: named };

export const Dark: Story = { globals: { theme: "dark" }, play: named };
