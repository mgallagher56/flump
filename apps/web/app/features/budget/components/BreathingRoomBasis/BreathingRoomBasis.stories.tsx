import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { sampleBudgetEntries } from "../../sampleBudgetEntries";
import { BreathingRoomBasis } from "./BreathingRoomBasis";

const meta: Meta<typeof BreathingRoomBasis> = {
  title: "5. Calculators/Budget/BreathingRoomBasis",
  tags: ["visual"],
  component: BreathingRoomBasis,
  parameters: { layout: "padded" },
  args: {
    entries: sampleBudgetEntries(),
    accounts: [
      { id: "a1", name: "Monzo current", type: "Current", balance: 3200 },
      { id: "a2", name: "Easy-access saver", type: "Saving", balance: 14_300 },
      { id: "a3", name: "Stocks and shares ISA", type: "Investment", balance: 9800 },
    ],
    accountDetails: [],
    onEditEssentials: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof BreathingRoomBasis>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Default: Story = {};

export const Open: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getAllByRole("button", { name: /What Breathing room counts/ })[0]);
    await expect(
      canvas.getAllByRole("region", { name: "Accounts it draws on" })[0],
    ).toBeInTheDocument();
    // Shown, not changed, here: the button opens Edit budget (spec choice D).
    await expect(canvas.queryByRole("switch")).toBeNull();
    await userEvent.click(
      canvas.getAllByRole("button", { name: "Change what is essential in Edit budget" })[0],
    );
    await expect(args.onEditEssentials).toHaveBeenCalled();
  },
};
