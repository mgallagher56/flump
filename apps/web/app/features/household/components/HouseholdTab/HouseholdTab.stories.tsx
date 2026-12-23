import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { HouseholdTab } from "./HouseholdTab";

const meta: Meta<typeof HouseholdTab> = {
  title: "3. Patterns/Household/HouseholdTab",
  component: HouseholdTab,
  parameters: { layout: "padded" },
  args: {
    data: {
      state: {
        household: {
          sharesJointSummary: false,
          withName: "Sam",
          sharesRetirementEstimate: false,
          sharesIncomeComparison: false,
          currenciesDiffer: false,
          sharedAccountIds: null,
          pastBalancesAccountIds: [],
        },
        invitation: null,
      },
      shareableAccounts: [
        {
          id: "acc-1",
          name: "Bills account",
          type: "Current",
          ownership: "joint",
          balance: 1234.5,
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
      shareableBudgetLines: [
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
      ],
    },
  },
};

export default meta;
type Story = StoryObj<typeof HouseholdTab>;

export const InAHousehold: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("You share a household with Sam.")).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Leave household" })).toBeInTheDocument();
  },
};

export const InAHouseholdDark: Story = { globals: { theme: "dark" } };

export const TwoCurrencies: Story = {
  args: {
    data: {
      state: {
        household: {
          sharesJointSummary: false,
          withName: "Sam",
          sharesRetirementEstimate: false,
          sharesIncomeComparison: false,
          currenciesDiffer: true,
          sharedAccountIds: null,
          pastBalancesAccountIds: [],
        },
        invitation: null,
      },
      shareableAccounts: null,
      shareableBudgetLines: null,
    },
  },
};

export const TwoCurrenciesDark: Story = { ...TwoCurrencies, globals: { theme: "dark" } };

export const NotInAHousehold: Story = {
  args: {
    data: {
      state: { household: null, invitation: null },
      shareableAccounts: null,
      shareableBudgetLines: null,
    },
  },
};

export const NotInAHouseholdDark: Story = {
  ...NotInAHousehold,
  globals: { theme: "dark" },
};
