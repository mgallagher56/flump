import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { sampleBudgetEntries } from "../../sampleBudgetEntries";
import { RunwayCalculator } from "./RunwayCalculator";

const meta: Meta<typeof RunwayCalculator> = {
  title: "5. Calculators/Budget/RunwayCalculator",
  tags: ["visual"],
  component: RunwayCalculator,
  parameters: { layout: "padded" },
  args: {
    entries: sampleBudgetEntries().concat([
      {
        ...sampleBudgetEntries()[0],
        id: "i2",
        name: "Freelance writing",
        amount: 300,
        isPrimaryIncome: false,
      },
    ]),
    accounts: [
      { id: "a1", name: "Monzo current", type: "Current", balance: 3200, currency: "GBP" },
      { id: "a2", name: "Easy-access saver", type: "Saving", balance: 14_300, currency: "GBP" },
      {
        id: "a3",
        name: "Stocks and shares ISA",
        type: "Investment",
        balance: 9800,
        currency: "GBP",
      },
    ],
    accountDetails: [],
  },
};

export default meta;
type Story = StoryObj<typeof RunwayCalculator>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
/** The amount on a result row, in whole pounds. */
const rowPounds = (row: Element | null | undefined) =>
  Number((row?.querySelector("dd")?.textContent ?? "").replaceAll(/[^0-9]/g, ""));

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The estimate uses the saved figure's accounts and income: no switches (owner, 20 Dec 2026).
    await expect(canvas.queryAllByRole("switch")).toHaveLength(0);
    const spending = () => canvas.getAllByTestId("runway-spending")[0];
    const before = rowPounds(spending());
    const input = canvas.getAllByLabelText("Spending reduction")[0];
    if (!input) {
      throw new Error("Spending reduction missing");
    }
    await userEvent.type(input, "100");
    // The spending line follows the reduction as it is typed.
    await expect(rowPounds(spending())).toBe(before - 100);
  },
};

/** As on the Budget page: the zone starts closed under the saved Breathing room figure, with a summary. */
export const Collapsible: Story = {
  args: { collapsible: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const drawer = canvas.getAllByRole("button", {
      name: "Show estimate: redundancy pay, a spending cut",
    })[0];
    if (!drawer) {
      throw new Error("Drawer toggle missing");
    }
    await expect(drawer.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(drawer);
    await expect(drawer.getAttribute("aria-expanded")).toBe("true");
    await expect(
      canvas.getAllByRole("region", { name: "Estimate a change" }).length,
    ).toBeGreaterThan(0);
  },
};
