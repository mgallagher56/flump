import {
  NET_WORTH_BASIS_WITH_PENSION,
  selectHoldingsOverTime,
  selectSavedNetWorthSeries,
} from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { HOLDINGS_ACCOUNTS, HOLDINGS_MONTHS, holdingsDetails } from "../../fixtures";
import { HoldingsOverTimeSection } from "./HoldingsOverTimeSection";

const holdings = selectHoldingsOverTime(
  selectSavedNetWorthSeries(
    HOLDINGS_ACCOUNTS,
    holdingsDetails(HOLDINGS_MONTHS),
    "2026-11",
    // The pension choice on, so the pension is one of the holdings drawn.
    NET_WORTH_BASIS_WITH_PENSION,
  ),
  HOLDINGS_ACCOUNTS,
);

const meta: Meta<typeof HoldingsOverTimeSection> = {
  title: "4. Charts/Snapshot/HoldingsOverTimeSection",
  tags: ["visual"],
  component: HoldingsOverTimeSection,
  parameters: { layout: "padded" },
  args: { holdings, currentMonth: "2026-11" },
};

export default meta;
type Story = StoryObj<typeof HoldingsOverTimeSection>;

export const WithGapAndSavedBalances: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByText(/Months with no check-in show as dashed bars\./)[0],
    ).toBeDefined();
    await userEvent.click(canvas.getByRole("button", { name: "Show data: what you own by month" }));
    await expect(
      canvas.getByRole("table", { name: "What you own by month and group" }),
    ).toBeDefined();
  },
};

export const WithGapAndSavedBalancesDark: Story = {
  ...WithGapAndSavedBalances,
  globals: { theme: "dark" },
};
