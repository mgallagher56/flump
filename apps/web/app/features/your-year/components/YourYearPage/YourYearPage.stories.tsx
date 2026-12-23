import { YOUR_YEAR_PARTS } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { HOLDINGS_ACCOUNTS, holdingsDetails } from "~/features/snapshot/fixtures";
import { COUNT_ALL, YEARS_DETAILS, YEARS_NOW } from "../../fixtures";
import { YourYearPage } from "./YourYearPage";

const meta: Meta<typeof YourYearPage> = {
  title: "6. Pages/Snapshot/YourYearPage",
  tags: ["visual"],
  component: YourYearPage,
  parameters: { layout: "fullscreen" },
  args: {
    accounts: HOLDINGS_ACCOUNTS,
    accountDetails: YEARS_DETAILS,
    basis: COUNT_ALL,
    checkedIn: true,
    currentMonth: YEARS_NOW,
    year: 2025,
    onYearChange: fn(),
    parts: { shown: YOUR_YEAR_PARTS, onChange: fn(), error: null },
  },
};

export default meta;
type Story = StoryObj<typeof YourYearPage>;

export const FinishedYear: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Net worth change in 2025")).toBeDefined();
    await userEvent.click(canvas.getByRole("button", { name: "Show each account" }));
    await expect(canvas.getByRole("columnheader", { name: "December 2024" })).toBeDefined();
  },
};

export const FinishedYearDark: Story = { ...FinishedYear, globals: { theme: "dark" } };

/** Debts larger than savings, then smaller: bars either side of zero, all one colour. */
export const NetWorthBelowZero: Story = {
  args: {
    accounts: HOLDINGS_ACCOUNTS.slice(1, 2).concat(HOLDINGS_ACCOUNTS.slice(7)),
    accountDetails: holdingsDetails(["2023-12", "2024-12", "2025-11", "2025-12"]).map((d) =>
      d.accountId === HOLDINGS_ACCOUNTS[1]?.id && d.year === 2025 ? { ...d, value: 31_000 } : d,
    ),
    parts: { shown: ["years"], onChange: fn(), error: null },
  },
};

export const OneMonthOnly: Story = {
  args: { accountDetails: holdingsDetails(["2025-12"]), currentMonth: "2025-12" },
};

export const NothingRecorded: Story = { args: { accountDetails: [] } };
