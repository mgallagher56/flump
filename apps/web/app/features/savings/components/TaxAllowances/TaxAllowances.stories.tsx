import { selectTaxAllowances } from "@flump/finance-engine";
import type { TaxAllowancesInput } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { TaxAllowances } from "./TaxAllowances";

type Records = NonNullable<TaxAllowancesInput["records"]>;

const record = (category: "savings_interest" | "dividend_income", amount: number) => ({
  id: category,
  name: category,
  type: "income" as const,
  source: "savings" as const,
  category,
  amount,
  frequency: "one-off" as const,
  date: "2026-06-01",
  endDate: null,
  notes: null,
});

/** The engine's figures on a fixed day, so the pictures never move. */
const worked = (
  annualSalary: number | null,
  monthlyIsa: number,
  income: { interest?: number; dividends?: number },
) => {
  const records: Records = [
    ...(income.interest ? [record("savings_interest", income.interest)] : []),
    ...(income.dividends ? [record("dividend_income", income.dividends)] : []),
  ];
  return selectTaxAllowances({
    accounts: [{ name: "Cash ISA", type: "Saving", monthlyContribution: monthlyIsa }],
    closedAccounts: [],
    facts: { employmentType: "employed", annualSalary },
    records,
    today: new Date("2026-12-22T12:00:00Z"),
  });
};

const meta: Meta<typeof TaxAllowances> = {
  title: "3. Patterns/Savings/TaxAllowances",
  component: TaxAllowances,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: { allowances: worked(30_000, 700, { interest: 600, dividends: 300 }) },
};

export default meta;
type Story = StoryObj<typeof TaxAllowances>;

export const Used: Story = {};

export const AboveTheAllowances: Story = {
  args: { allowances: worked(40_000, 2500, { interest: 1400, dividends: 2000 }) },
  // The working open: the sums behind the figures.
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const toggle of canvas.getAllByRole("button", { name: "How this is worked out" })) {
      await userEvent.click(toggle);
    }
    // 1,400 - 1,000 = 400.
    await waitFor(() =>
      expect(canvas.getAllByText(/^Interest recorded: £1,400\..*Above: £400\.$/)[0]).toBeVisible(),
    );
  },
};

export const NothingRecorded: Story = { args: { allowances: worked(30_000, 0, {}) } };

export const NoSavingsAllowance: Story = {
  args: { allowances: worked(130_000, 700, { interest: 800, dividends: 300 }) },
};
