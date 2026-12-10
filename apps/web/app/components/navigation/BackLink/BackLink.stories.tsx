import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { BackLink } from "./BackLink";

const meta: Meta<typeof BackLink> = {
  title: "3. Patterns/Navigation/BackLink",
  component: BackLink,
};
export default meta;
type Story = StoryObj<typeof BackLink>;

export const ToParentPage: Story = {
  args: { to: "/app/accounts", children: "Back to accounts" },
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getByRole("link", {
      name: "Back to accounts",
    });
    await expect(link).toHaveAttribute("href", "/app/accounts");
  },
};

export const ToParentPageDark: Story = {
  ...ToParentPage,
  globals: { theme: "dark" },
};

export const LeavesAFlow: Story = {
  args: { onClick: fn(), children: "Back to budget" },
  play: async ({ args, canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Back to budget" }));
    await expect(args.onClick).toHaveBeenCalledTimes(1);
  },
};

export const LeavesAFlowDark: Story = {
  ...LeavesAFlow,
  globals: { theme: "dark" },
};
