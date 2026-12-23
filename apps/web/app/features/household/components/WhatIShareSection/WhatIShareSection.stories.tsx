import { RECENT_LOGIN } from "@flump/copy/conflict";
import { HOUSEHOLD_INCOME_COMPARISON, HOUSEHOLD_SHARING } from "@flump/copy/household";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { WhatIShareSection } from "./WhatIShareSection";

const meta: Meta<typeof WhatIShareSection> = {
  title: "3. Patterns/Household/WhatIShareSection",
  component: WhatIShareSection,
  parameters: { layout: "padded" },
  args: {
    sharesRetirementEstimate: false,
    sharesIncomeComparison: false,
    failure: null,
    onRetirementShareChange: fn(),
    onIncomeComparisonChange: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof WhatIShareSection>;

export const Off: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("switch", { name: HOUSEHOLD_SHARING.label }));
    await expect(args.onRetirementShareChange).toHaveBeenCalledWith(true);
    await userEvent.click(canvas.getByRole("switch", { name: HOUSEHOLD_INCOME_COMPARISON.label }));
    await expect(args.onIncomeComparisonChange).toHaveBeenCalledWith(true);
  },
};

export const OffDark: Story = { globals: { theme: "dark" } };

export const On: Story = {
  args: { sharesRetirementEstimate: true, sharesIncomeComparison: true },
};

export const OnDark: Story = {
  args: { sharesRetirementEstimate: true, sharesIncomeComparison: true },
  globals: { theme: "dark" },
};

export const WithAccounts: Story = {
  args: {
    accounts: [
      {
        id: "acc-1",
        name: "Bills account",
        type: "Current",
        ownership: "joint",
        balance: 1450.25,
        currency: "GBP",
        shared: true,
        includesPast: false,
      },
      {
        id: "acc-2",
        name: "Workplace pension",
        type: "Pension",
        ownership: "sole",
        balance: 42_500,
        currency: "GBP",
        shared: false,
        includesPast: false,
      },
    ],
    onAccountShareChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const pensionSwitch = canvas.getByRole("switch", { name: "Share Workplace pension" });
    await expect(pensionSwitch).not.toBeChecked();
    await userEvent.click(pensionSwitch);
    await expect(args.onAccountShareChange).toHaveBeenCalledWith("acc-2", true);
  },
};

export const WithAccountsDark: Story = { ...WithAccounts, globals: { theme: "dark" } };

/** Both choices for an account are on: shared, with its earlier months. */
export const WithPastBalances: Story = {
  args: {
    accounts: [
      {
        id: "acc-1",
        name: "Bills account",
        type: "Current",
        ownership: "joint",
        balance: 1450.25,
        currency: "GBP",
        shared: true,
        includesPast: true,
      },
    ],
    onAccountShareChange: fn(),
    onAccountPastChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const past = within(canvasElement).getByRole("switch", {
      name: "Include past balances of Bills account",
    });
    await expect(past).toBeChecked();
    await userEvent.click(past);
    await expect(args.onAccountPastChange).toHaveBeenCalledWith("acc-1", false);
  },
};

export const WithPastBalancesDark: Story = { ...WithPastBalances, globals: { theme: "dark" } };

/** Refused because the last sign-in is too old. */
export const SignInAgain: Story = {
  args: { ...WithAccounts.args, failure: { message: RECENT_LOGIN, signInAgain: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(RECENT_LOGIN);
    await expect(canvas.getByRole("button", { name: "Sign in again" })).toBeEnabled();
  },
};

export const SignInAgainDark: Story = { ...SignInAgain, globals: { theme: "dark" } };

export const WithBudgetLines: Story = {
  args: {
    ...WithAccounts.args,
    budgetLines: [
      {
        line: "housing",
        name: "Rent",
        category: "housing",
        joint: true,
        monthly: 600,
        currency: "GBP",
        severalCurrencies: false,
        shared: true,
      },
      {
        line: "gym",
        name: "Gym",
        category: "expenses",
        joint: false,
        monthly: 40,
        currency: "GBP",
        severalCurrencies: false,
        shared: false,
      },
    ],
    onBudgetLineShareChange: fn(),
  },
};

export const WithBudgetLinesDark: Story = { ...WithBudgetLines, globals: { theme: "dark" } };
