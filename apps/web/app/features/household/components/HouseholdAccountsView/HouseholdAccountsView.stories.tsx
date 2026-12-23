import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { HouseholdAccountsView } from "./HouseholdAccountsView";

const SAMPLE_DATA = {
  withName: "Sam",
  view: {
    accounts: [
      {
        accountId: "11111111-1111-4111-8111-111111111111",
        name: "Bills account",
        type: "Current" as const,
        accountSubtype: null,
        childMoney: false,
        ownership: "joint" as const,
        wholeBalance: 2400,
        myShare: 1200,
        addedBy: "you" as const,
        original: null,
        history: [],
      },
      {
        accountId: null,
        name: "Credit card",
        type: "Credit Card" as const,
        accountSubtype: null,
        childMoney: false,
        ownership: "sole" as const,
        wholeBalance: -850,
        myShare: null,
        addedBy: "other" as const,
        original: null,
        history: [],
      },
      {
        accountId: "22222222-2222-4222-8222-222222222222",
        name: "Workplace pension",
        type: "Pension" as const,
        accountSubtype: null,
        childMoney: false,
        ownership: "sole" as const,
        wholeBalance: 45_000,
        myShare: null,
        addedBy: "you" as const,
        original: null,
        history: [],
      },
    ],
    netWorth: {
      netWorth: 46_550,
      totalAssets: 47_400,
      totalLiabilities: 850,
    },
    netWorthHistory: [],
    conversion: null,
  },
};

const meta: Meta<typeof HouseholdAccountsView> = {
  title: "3. Patterns/Household/HouseholdAccountsView",
  component: HouseholdAccountsView,
  parameters: { layout: "padded" },
  args: { data: SAMPLE_DATA },
};

export default meta;
type Story = StoryObj<typeof HouseholdAccountsView>;

export const Populated: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("What is owned")).toBeInTheDocument();
    await expect(canvas.getByText("What is owed")).toBeInTheDocument();
  },
};

export const PopulatedDark: Story = { globals: { theme: "dark" } };

export const Empty: Story = {
  args: {
    data: {
      withName: "Sam",
      view: {
        accounts: [],
        netWorth: { netWorth: 0, totalAssets: 0, totalLiabilities: 0 },
        netWorthHistory: [],
        conversion: null,
      },
    },
  },
};

export const EmptyDark: Story = { ...Empty, globals: { theme: "dark" } };

/** The viewer keeps the joint account in euros from before a move: converted, then their half. */
export const Converted: Story = {
  args: {
    data: {
      ...SAMPLE_DATA,
      view: {
        ...SAMPLE_DATA.view,
        accounts: SAMPLE_DATA.view.accounts.map((account) =>
          account.myShare === null
            ? account
            : {
                ...account,
                wholeBalance: 17_408,
                myShare: 8704,
                original: { amount: 20_000, currency: "EUR" },
              },
        ),
        netWorth: { netWorth: 7854, totalAssets: 8704, totalLiabilities: 850 },
        conversion: {
          currency: "GBP",
          rateDate: "2026-12-22",
          rates: [{ currency: "EUR", rate: 0.8704 }],
        },
      },
    },
  },
};

export const ConvertedDark: Story = { ...Converted, globals: { theme: "dark" } };
