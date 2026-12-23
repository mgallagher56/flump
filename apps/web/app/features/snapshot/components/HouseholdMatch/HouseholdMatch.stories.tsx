import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { HouseholdMatch } from "./HouseholdMatch";

const joint = {
  ref: "11111111-1111-4111-8111-111111111111",
  name: "Joint current",
  type: "Current",
  balance: 2120.5,
};
const saver = {
  ref: "22222222-2222-4222-8222-222222222222",
  name: "Holiday pot",
  type: "Saving",
  balance: null,
};

const meta: Meta<typeof HouseholdMatch> = {
  title: "3. Patterns/Snapshot/HouseholdMatch",
  component: HouseholdMatch,
  parameters: { layout: "padded" },
  args: {
    accountId: "a1",
    accountName: "Bills",
    offer: { choices: [joint, saver], matched: joint, balance: 2120.5 },
    onUse: fn(),
    onMatch: fn(async () => true),
  },
};

export default meta;
type Story = StoryObj<typeof HouseholdMatch>;

export const WithBalance: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Use £2,120.50/ }));
    await expect(args.onUse).toHaveBeenCalledWith(2120.5);
  },
};

export const WithBalanceDark: Story = { ...WithBalance, globals: { theme: "dark" } };

export const NotMatched: Story = {
  args: { offer: { choices: [joint, saver], matched: null, balance: null } },
};

export const Choosing: Story = {
  ...NotMatched,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Match a shared account/ }));
    await expect(canvas.getByRole("combobox", { name: "Same account as" })).toBeVisible();
  },
};

export const ChoosingDark: Story = { ...Choosing, globals: { theme: "dark" } };

export const NotSaved: Story = { args: { failure: "failed" } };

export const NothingLeftToMatch: Story = { args: { offer: null, failure: "failed" } };

export const NotSavedDark: Story = { ...NotSaved, globals: { theme: "dark" } };
