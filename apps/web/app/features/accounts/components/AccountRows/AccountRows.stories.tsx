import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { AccountRows } from "./AccountRows";

const meta: Meta<typeof AccountRows> = {
  title: "3. Patterns/Accounts/AccountRows",
  component: AccountRows,
  parameters: { layout: "padded" },
  args: {
    label: "Your accounts",
    rows: [
      {
        id: "a1",
        name: "Everyday account",
        type: "Current",
        detail: "Current account",
        value: 2350,
      },
      { id: "a2", name: "Cash ISA", type: "Saving", detail: "Savings", value: 20_000 },
      { id: "a3", name: "Old employer pot", type: "Pension", detail: "Past pot", value: 58_700 },
      {
        id: "a4",
        name: "Rewards credit card",
        type: "Credit Card",
        detail: "Credit card",
        value: null,
      },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof AccountRows>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const links = within(canvasElement).getAllByRole("link", { name: "Cash ISA" });
    await expect(links[0]).toHaveProperty("pathname", "/app/accounts/a2");
  },
};

/** Someone else's accounts, shared with the household: nothing to open, so no link and no arrow. */
export const ReadOnly: Story = {
  args: { opens: false },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryAllByRole("link")).toHaveLength(0);
  },
};

/** Every line a row can hold, and a list long enough to keep the rest behind "Show all". */
export const EveryLine: Story = {
  args: {
    noun: { one: "debt", other: "debts" },
    rows: Array.from({ length: 10 }, (_, i) => ({
      id: `d${i}`,
      name: `Card ${i + 1}`,
      type: "Credit Card",
      detail: "Credit card · Rate not added",
      note: i === 0 ? { id: "check-d0", text: "Check this balance" } : undefined,
      extra: i === 1 ? <a href="#payoff">Set a month to finish by</a> : undefined,
      value: 100 * (i + 1),
      valueDetail: i === 2 ? "Not counted" : undefined,
    })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("link", { name: "Card 1" })).toHaveAccessibleDescription(
      "Check this balance",
    );
    await expect(canvas.queryByRole("link", { name: "Card 9" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Show all 10 debts" })).toBeVisible();
  },
};
