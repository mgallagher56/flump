import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { ClosedAccounts } from "./ClosedAccounts";

const meta: Meta<typeof ClosedAccounts> = {
  title: "3. Patterns/Accounts/ClosedAccounts",
  component: ClosedAccounts,
  parameters: { layout: "padded" },
  args: {
    accounts: [
      { id: "a", name: "Holiday saver", type: "Saving", closedOn: "2026-12-22" },
      { id: "b", name: "Store card", type: "Credit Card", closedOn: "2026-10-05" },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof ClosedAccounts>;

/** Shut to how many there are; opened, each row says the day it closed and can be reopened. */
export const Two: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Closed accounts/ }));
    // The content fades in after a press, so it is visible once the fade ends.
    await waitFor(() => expect(canvas.getByText("Closed on 22 Dec 2026")).toBeVisible());
    await expect(canvas.getByRole("button", { name: "Reopen Holiday saver" })).toBeVisible();
  },
};

export const TwoDark: Story = { ...Two, globals: { theme: "dark" } };
