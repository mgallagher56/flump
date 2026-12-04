import { DEFAULT_NET_WORTH_BASIS } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { EXAMPLE_ACCOUNTS, exampleDetails, TREND_MONTHS } from "../../fixtures";
import { ForecastComparison } from "./ForecastComparison";

/** Example saved details: a rate and a monthly saving on the ISA, a rate and payment on the mortgage. */
const ACCOUNTS_WITH_TERMS = EXAMPLE_ACCOUNTS.map((a) =>
  a.type === "ISA"
    ? { ...a, interestRate: 4, monthlyContribution: 250 }
    : a.type === "Mortgage"
      ? { ...a, interestRate: 4.5, monthlyContribution: 1100 }
      : a,
);

const meta: Meta<typeof ForecastComparison> = {
  title: "4. Charts/Snapshot/ForecastComparison",
  tags: ["visual"],
  component: ForecastComparison,
  args: {
    accounts: ACCOUNTS_WITH_TERMS,
    accountDetails: exampleDetails(TREND_MONTHS),
    currentMonth: "2026-11",
    basis: DEFAULT_NET_WORTH_BASIS,
    leftOut: [],
  },
};

export default meta;
type Story = StoryObj<typeof ForecastComparison>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText("Start month")).toHaveValue("2025-11");
    await expect(
      canvas.getByText(/uses today's saved rates and payments for past months too/),
    ).toBeVisible();
    await userEvent.selectOptions(canvas.getByLabelText("Start month"), "2026-05");
    await expect(canvas.getByLabelText("Start month")).toHaveValue("2026-05");
  },
};

export const Dark: Story = { ...Default, globals: { theme: "dark" } };
