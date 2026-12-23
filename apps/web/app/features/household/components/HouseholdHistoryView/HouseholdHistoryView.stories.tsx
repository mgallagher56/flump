import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { HouseholdHistoryView } from "./HouseholdHistoryView";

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
        history: [
          { year: 2026, month: 8, value: 1800 },
          { year: 2026, month: 9, value: 2100 },
          { year: 2026, month: 10, value: 2400 },
        ],
      },
      {
        accountId: null,
        name: "Holiday pot",
        type: "Saving" as const,
        accountSubtype: null,
        childMoney: false,
        ownership: "sole" as const,
        wholeBalance: 3500,
        myShare: null,
        addedBy: "other" as const,
        original: null,
        history: [
          { year: 2026, month: 8, value: 2500 },
          { year: 2026, month: 9, value: 3000 },
          { year: 2026, month: 10, value: 3500 },
        ],
      },
    ],
    // The bills account at the caller's 50% share plus the holiday pot: 1,200 + 3,500.
    netWorth: {
      netWorth: 4700,
      totalAssets: 4700,
      totalLiabilities: 0,
    },
    // Each month the same way: 900 + 2,500, 1,050 + 3,000, 1,200 + 3,500.
    conversion: null,
    netWorthHistory: [
      {
        month: "2026-08",
        netWorth: 3400,
        totalAssets: 3400,
        totalLiabilities: 0,
        allCarried: false,
      },
      {
        month: "2026-09",
        netWorth: 4050,
        totalAssets: 4050,
        totalLiabilities: 0,
        allCarried: false,
      },
      {
        month: "2026-10",
        netWorth: 4700,
        totalAssets: 4700,
        totalLiabilities: 0,
        allCarried: false,
      },
    ],
  },
};

const meta: Meta<typeof HouseholdHistoryView> = {
  title: "3. Patterns/Household/HouseholdHistoryView",
  component: HouseholdHistoryView,
  parameters: { layout: "padded" },
  args: { data: SAMPLE_DATA },
};

export default meta;
type Story = StoryObj<typeof HouseholdHistoryView>;

export const Populated: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Household net worth over time")).toBeInTheDocument();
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
